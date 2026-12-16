/* Arduino simulator screen: a code editor, a 3D bench with an Arduino Uno and parts, and the Serial Monitor.
   The sketch is compiled by ino-cc.js and run by ino-rt.js; the parts read the pins and show what the code
   writes (LED light, LCD and OLED text, servo angle, NeoPixel colours…). three.js is loaded when the screen opens. */
(function(){
'use strict';
const {$, esc} = EC;
const v = $('#v-sim'); if (!v) return;
const VER = ((document.currentScript && document.currentScript.src || '').match(/\?v=[^&#]+/) || [''])[0];
const PINS = [-1].concat(Array.from({length: 20}, (_, i) => i));
const pinName = p => p < 0 ? '—' : p >= 14 ? 'A' + (p - 14) : 'D' + p;
const SIGCOL = [0xf4a63a, 0x4fc3f7, 0xa5d65a, 0xf06292, 0xffd54f, 0x9575cd, 0x4db6ac, 0xff8a65, 0x81c784, 0xba68c8, 0x64b5f6, 0xffb74d, 0xe57373, 0x4dd0e1, 0xaed581, 0xf48fb1, 0x7986cb, 0xdce775, 0x90a4ae, 0xff7043];

/* ============================== part types ============================== */
// pins: [key, label, default]; fixed wires: [anchor, GND|5V|SDA|SCL]
const TYPES = {
  led: {name: 'LED', pins: [['pin', 'Anode (+), through 220 Ω', 13]], fixed: [['k', 'GND']], props: {color: 'red'}, w: 6},
  rgb: {name: 'RGB LED', pins: [['r', 'Red', 9], ['g', 'Green', 10], ['b', 'Blue', 11]], fixed: [['k', 'GND']], props: {}, w: 8},
  button: {name: 'Push button', pins: [['pin', 'Signal', 2]], fixed: [['o', 'GND']], props: {wire: 'gnd', color: 'red'}, w: 12},
  switch: {name: 'Slide switch', pins: [['pin', 'Signal', 7]], fixed: [['o', '5V']], props: {on: 0}, w: 12},
  pot: {name: 'Potentiometer', pins: [['pin', 'Wiper', 14]], fixed: [['a', 'GND'], ['b', '5V']], props: {value: 0.5}, w: 14},
  ldr: {name: 'Light sensor (LDR)', pins: [['pin', 'Analog out', 15]], fixed: [['g', 'GND'], ['v', '5V']], props: {lux: 300}, w: 12},
  tmp36: {name: 'TMP36 temperature', pins: [['pin', 'Vout', 16]], fixed: [['g', 'GND'], ['v', '5V']], props: {temp: 24}, w: 8},
  pir: {name: 'PIR motion sensor', pins: [['pin', 'OUT', 2]], fixed: [['g', 'GND'], ['v', '5V']], props: {}, w: 24},
  buzzer: {name: 'Buzzer', pins: [['pin', '+', 8]], fixed: [['k', 'GND']], props: {}, w: 12},
  servo: {name: 'Servo motor', pins: [['pin', 'Signal', 9]], fixed: [['g', 'GND'], ['v', '5V']], props: {}, w: 24},
  lcd: {name: 'LCD 16×2', pins: [['rs', 'RS', 12], ['en', 'E', 11], ['d4', 'D4', 5], ['d5', 'D5', 4], ['d6', 'D6', 3], ['d7', 'D7', 2]], fixed: [['g', 'GND'], ['v', '5V']], props: {cols: 16, rows: 2}, w: 80},
  lcdi2c: {name: 'LCD I2C', pins: [], fixed: [['g', 'GND'], ['v', '5V'], ['sda', 'SDA'], ['scl', 'SCL']], props: {cols: 16, rows: 2, addr: 0x27}, w: 80},
  oled: {name: 'OLED 128×64', pins: [], fixed: [['g', 'GND'], ['v', '5V'], ['scl', 'SCL'], ['sda', 'SDA']], props: {}, w: 27},
  neo: {name: 'NeoPixel ring', pins: [['pin', 'DIN', 6]], fixed: [['g', 'GND'], ['v', '5V']], props: {n: 12, shape: 'ring'}, w: 40},
  sonar: {name: 'Ultrasonic HC-SR04', pins: [['trig', 'Trig', 9], ['echo', 'Echo', 10]], fixed: [['g', 'GND'], ['v', '5V']], props: {cm: 100}, w: 45},
  dht: {name: 'DHT22 temp. & humidity', pins: [['pin', 'Data', 2]], fixed: [['g', 'GND'], ['v', '5V']], props: {temp: 24, hum: 45}, w: 16},
  seg7: {name: '7-segment digit', pins: [['a', 'a', 2], ['b', 'b', 3], ['c', 'c', 4], ['d', 'd', 5], ['e', 'e', 6], ['f', 'f', 7], ['g', 'g', 8], ['dp', 'dp', 9]], fixed: [['k', 'GND']], props: {common: 'cathode'}, w: 14},
  keypad: {name: 'Keypad 4×4', pins: [['r1', 'Row 1', 9], ['r2', 'Row 2', 8], ['r3', 'Row 3', 7], ['r4', 'Row 4', 6], ['c1', 'Col 1', 5], ['c2', 'Col 2', 4], ['c3', 'Col 3', 3], ['c4', 'Col 4', 2]], fixed: [], props: {}, w: 70},
  joystick: {name: 'Joystick', pins: [['x', 'VRx', 14], ['y', 'VRy', 15], ['sw', 'SW', 2]], fixed: [['g', 'GND'], ['v', '5V']], props: {jx: .5, jy: .5}, w: 26},
  slidepot: {name: 'Slide potentiometer', pins: [['pin', 'Wiper', 14]], fixed: [['a', 'GND'], ['b', '5V']], props: {value: .5}, w: 45},
  ir: {name: 'IR obstacle sensor', pins: [['pin', 'OUT', 7]], fixed: [['g', 'GND'], ['v', '5V']], props: {near: 0}, w: 32},
  mq2: {name: 'Gas sensor MQ-2', pins: [['pin', 'A0', 14]], fixed: [['g', 'GND'], ['v', '5V']], props: {ppm: 300}, w: 32},
  soil: {name: 'Soil moisture sensor', pins: [['pin', 'A0', 15]], fixed: [['g', 'GND'], ['v', '5V']], props: {wet: 40}, w: 20},
  relay: {name: 'Relay module', pins: [['pin', 'IN', 7]], fixed: [['g', 'GND'], ['v', '5V']], props: {}, w: 26},
  motor: {name: 'DC motor + driver', pins: [['pin', 'Speed (PWM)', 5]], fixed: [['k', 'GND']], props: {}, w: 26},
  ledbar: {name: 'LED bar graph (10)', pins: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => ['l' + i, 'LED ' + i, i + 1]), fixed: [['k', 'GND']], props: {color: 'red'}, w: 26},
  sr595: {name: '74HC595 shift register', pins: [['ds', 'DS (data)', 11], ['shcp', 'SH_CP (clock)', 12], ['stcp', 'ST_CP (latch)', 8]], fixed: [['g', 'GND'], ['v', '5V']], props: {}, w: 24},
  ic: {name: 'Logic gate IC (74HC)', pins: [['a1', 'Gate 1 input A', 2], ['b1', 'Gate 1 input B', 3], ['y1', 'Gate 1 output Y', 4], ['a2', 'Gate 2 input A', -1], ['b2', 'Gate 2 input B', -1], ['y2', 'Gate 2 output Y', -1]], fixed: [['g', 'GND'], ['v', '5V']], props: {chip: '74HC08'}, w: 22},
  resistor: {name: 'Resistor', pins: [['pin', 'Leg 1', 13]], fixed: [['k', 'GND']], props: {ohm: 220}, w: 12},
  capacitor: {name: 'Capacitor', pins: [['pin', '+ leg', 14]], fixed: [['k', 'GND']], props: {uf: 100}, w: 10},
  diode: {name: 'Diode 1N4007', pins: [['pin', 'Anode', 7]], fixed: [['k', 'GND']], props: {}, w: 10},
  npn: {name: 'NPN transistor', pins: [['pin', 'Base (via 1 kΩ)', 9]], fixed: [['k', 'GND']], props: {}, w: 8}
};
// 74HC chips: the gate each holds (four of them; two can be wired here)
const CHIPS = {'74HC08': ['AND', (a, b) => a & b], '74HC32': ['OR', (a, b) => a | b], '74HC00': ['NAND', (a, b) => (a & b) ^ 1], '74HC02': ['NOR', (a, b) => (a | b) ^ 1], '74HC86': ['XOR', (a, b) => a ^ b], '74HC04': ['NOT', a => a ^ 1]};
// short names printed next to the pins on the bench
const SHORT = {pin: '', k: 'GND', g: 'GND', v: 'VCC', o: '', a: 'GND', b: '5V', sda: 'SDA', scl: 'SCL'};
const BANDS = ['#111', '#7a4a1e', '#d32f2f', '#f57c00', '#fbc02d', '#2e7d32', '#1565c0', '#6a1b9a', '#757575', '#f5f5f5'];
const BANDN = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
function bands(ohm){ ohm = Math.max(1, Math.round(ohm)); const e = Math.max(0, String(ohm).length - 2); const d = Math.round(ohm / Math.pow(10, e)); const s = String(d).padStart(2, '0'); return [+s[0], +s[1], e]; }
const LEDCOL = {red: 0xff2a2a, green: 0x22ff55, blue: 0x3a7bff, yellow: 0xffe03a, white: 0xffffff, orange: 0xff8a1a};
const KEYS = ['123A', '456B', '789C', '*0#D'];

/* ============================== examples ============================== */
const P = (t, x, z, p, r) => ({t, x, z, r: r || 0, p: p || {}});
const EX = {
  blink: {name: 'Blink', parts: [P('led', 70, -10, {pin: 13, color: 'red'})], code:
`// Blink: the LED on pin 13 (and the "L" LED on the board) turns on and off
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  Serial.println("ON");
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  Serial.println("OFF");
  delay(500);
}
`},
  lcd: {name: 'LCD 16×2: hello + timer', parts: [P('lcd', 0, -78), P('pot', 80, 0, {pin: 14})], code:
`#include <LiquidCrystal.h>

// RS, E, D4, D5, D6, D7
LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

byte heart[8] = {0b00000, 0b01010, 0b11111, 0b11111, 0b01110, 0b00100, 0b00000, 0b00000};

void setup() {
  lcd.begin(16, 2);
  lcd.createChar(0, heart);
  lcd.print("Hello, world!");
  lcd.setCursor(15, 0);
  lcd.write(byte(0));
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Up: ");
  lcd.print(millis() / 1000);
  lcd.print("s  A0=");
  lcd.print(analogRead(A0));
  lcd.print("   ");
  delay(200);
}
`},
  weather: {name: 'Weather station (DHT22 + LCD I2C)', parts: [P('lcdi2c', 0, -78), P('dht', 75, 0, {pin: 2})], code:
`#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <DHT.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
DHT dht(2, DHT22);

void setup() {
  Serial.begin(9600);
  lcd.init();
  lcd.backlight();
  dht.begin();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    lcd.setCursor(0, 0);
    lcd.print("Sensor error    ");
    return;
  }
  lcd.setCursor(0, 0);
  lcd.print("Temp: ");
  lcd.print(t, 1);
  lcd.print((char)223);
  lcd.print("C   ");
  lcd.setCursor(0, 1);
  lcd.print("Hum:  ");
  lcd.print(h, 1);
  lcd.print(" %   ");
  Serial.print(t); Serial.print(" C, "); Serial.print(h); Serial.println(" %");
  delay(1000);
}
`},
  oled: {name: 'OLED: text, shapes, bouncing ball', parts: [P('oled', 70, -20)], code:
`#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);

int x = 10, y = 30, dx = 2, dy = 1;

void setup() {
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.clearDisplay();
  display.setTextSize(2);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(10, 20);
  display.println("Hello!");
  display.display();
  delay(1500);
}

void loop() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("t = ");
  display.print(millis() / 1000.0, 1);
  display.drawRect(0, 10, 128, 54, SSD1306_WHITE);
  display.fillCircle(x, y, 4, SSD1306_WHITE);
  display.display();
  x += dx; y += dy;
  if (x < 5 || x > 122) dx = -dx;
  if (y < 15 || y > 58) dy = -dy;
  delay(20);
}
`},
  button: {name: 'Button toggles an LED', parts: [P('button', 62, 10, {pin: 2, wire: 'gnd'}), P('led', 80, -15, {pin: 8, color: 'green'})], code:
`// Press the button (click it) to toggle the LED.
const int BUTTON = 2;
const int LED = 8;
bool ledOn = false;
int last = HIGH;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);   // pressed = LOW
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int now = digitalRead(BUTTON);
  if (last == HIGH && now == LOW) {
    ledOn = !ledOn;
    digitalWrite(LED, ledOn);
    Serial.print("LED is ");
    Serial.println(ledOn ? "on" : "off");
    delay(30);   // debounce
  }
  last = now;
}
`},
  fade: {name: 'Potentiometer dims an LED (PWM)', parts: [P('pot', 62, 10, {pin: 14, value: 0.3}), P('led', 82, -15, {pin: 9, color: 'yellow'})], code:
`// Turn the knob (drag it up or down) to change the brightness.
void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(A0);              // 0..1023
  int level = map(raw, 0, 1023, 0, 255); // 0..255
  analogWrite(9, level);
  float volts = raw * 5.0 / 1023;
  Serial.print("A0 = "); Serial.print(raw);
  Serial.print("  ("); Serial.print(volts, 2); Serial.println(" V)");
  delay(100);
}
`},
  servo: {name: 'Servo follows a knob', parts: [P('servo', 75, -18, {pin: 9}), P('pot', 62, 22, {pin: 14})], code:
`#include <Servo.h>

Servo arm;

void setup() {
  arm.attach(9);
  Serial.begin(9600);
}

void loop() {
  int angle = map(analogRead(A0), 0, 1023, 0, 180);
  arm.write(angle);
  Serial.println(angle);
  delay(15);
}
`},
  sonar: {name: 'Ultrasonic distance on LCD I2C', parts: [P('sonar', 80, 20, {trig: 9, echo: 10}), P('lcdi2c', 0, -78)], code:
`#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
const int TRIG = 9, ECHO = 10;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  lcd.init();
  lcd.backlight();
  lcd.print("Distance:");
}

void loop() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH);
  int cm = us / 58;
  lcd.setCursor(0, 1);
  lcd.print(cm);
  lcd.print(" cm      ");
  delay(200);
}
`},
  neo: {name: 'NeoPixel rainbow', parts: [P('neo', 75, -10, {pin: 6, n: 16, shape: 'ring'})], code:
`#include <Adafruit_NeoPixel.h>

#define PIN 6
#define COUNT 16
Adafruit_NeoPixel ring(COUNT, PIN, NEO_GRB + NEO_KHZ800);

void setup() {
  ring.begin();
  ring.setBrightness(120);
}

long first = 0;

void loop() {
  for (int i = 0; i < COUNT; i++) {
    long hue = first + i * 65536L / COUNT;
    ring.setPixelColor(i, ring.ColorHSV(hue));
  }
  ring.show();
  first += 512;
  delay(20);
}
`},
  traffic: {name: 'Traffic light', parts: [P('led', 64, -20, {pin: 12, color: 'red'}), P('led', 74, -20, {pin: 11, color: 'yellow'}), P('led', 84, -20, {pin: 10, color: 'green'})], code:
`const int RED = 12, YELLOW = 11, GREEN = 10;

void light(int r, int y, int g, int ms) {
  digitalWrite(RED, r);
  digitalWrite(YELLOW, y);
  digitalWrite(GREEN, g);
  delay(ms);
}

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
}

void loop() {
  light(1, 0, 0, 3000);   // stop
  light(1, 1, 0, 800);    // get ready
  light(0, 0, 1, 3000);   // go
  for (int i = 0; i < 3; i++) {   // green blinks
    light(0, 0, 0, 300);
    light(0, 0, 1, 300);
  }
  light(0, 1, 0, 1000);   // slow down
}
`},
  keypad: {name: 'Keypad password + LCD I2C', parts: [P('keypad', 15, 92), P('lcdi2c', 0, -78)], code:
`#include <Keypad.h>
#include <LiquidCrystal_I2C.h>

const byte ROWS = 4, COLS = 4;
char keys[ROWS][COLS] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
byte rowPins[ROWS] = {9, 8, 7, 6};
byte colPins[COLS] = {5, 4, 3, 2};
Keypad pad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);
LiquidCrystal_I2C lcd(0x27, 16, 2);

String typed = "";
const String SECRET = "1234";

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.print("Code? (# = OK)");
}

void loop() {
  char k = pad.getKey();
  if (!k) return;
  if (k == '#') {
    lcd.clear();
    lcd.print(typed == SECRET ? "Open :)" : "Wrong code");
    typed = "";
    delay(1500);
    lcd.clear();
    lcd.print("Code? (# = OK)");
  } else if (k == '*') {
    typed = "";
  } else {
    typed += k;
  }
  lcd.setCursor(0, 1);
  lcd.print("                ");
  lcd.setCursor(0, 1);
  for (unsigned int i = 0; i < typed.length(); i++) lcd.print('*');
}
`},
  serial: {name: 'Serial calculator', parts: [], code:
`// Type two numbers in the Serial Monitor, e.g. "12 30", then Send.
void setup() {
  Serial.begin(9600);
  Serial.println("Send two numbers:");
}

void loop() {
  if (Serial.available() > 0) {
    long a = Serial.parseInt();
    long b = Serial.parseInt();
    Serial.print(a); Serial.print(" + "); Serial.print(b);
    Serial.print(" = "); Serial.println(a + b);
    Serial.print(a); Serial.print(" * "); Serial.print(b);
    Serial.print(" = "); Serial.println(a * b);
    while (Serial.available()) Serial.read();
  }
}
`},
  seg: {name: '7-segment counter', parts: [P('seg7', 75, 0)], code:
`// segments a..g on pins 2..8, common cathode
const byte DIGITS[10] = {
  0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
  0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111
};

void show(int n) {
  for (int s = 0; s < 7; s++) {
    digitalWrite(2 + s, bitRead(DIGITS[n], s));
  }
}

void setup() {
  for (int p = 2; p <= 9; p++) pinMode(p, OUTPUT);
}

void loop() {
  for (int n = 0; n < 10; n++) {
    show(n);
    digitalWrite(9, n % 2);   // the dot blinks
    delay(700);
  }
}
`},
  melody: {name: 'Buzzer melody', parts: [P('buzzer', 72, 0, {pin: 8})], code:
`// tone(pin, frequency, duration): turn the sound on with the speaker button above
int notes[] = {262, 294, 330, 349, 392, 440, 494, 523};
int lengths[] = {4, 4, 4, 4, 4, 4, 4, 2};

void setup() {
  Serial.begin(9600);
}

void loop() {
  for (int i = 0; i < 8; i++) {
    int ms = 1000 / lengths[i];
    Serial.print("Note "); Serial.println(notes[i]);
    tone(8, notes[i], ms);
    delay(ms * 1.3);
  }
  noTone(8);
  delay(1000);
}
`},
  rgb: {name: 'RGB LED colour fade', parts: [P('rgb', 72, -5, {r: 9, g: 10, b: 11})], code:
`void setColor(int r, int g, int b) {
  analogWrite(9, r);
  analogWrite(10, g);
  analogWrite(11, b);
}

void setup() {}

void loop() {
  for (int i = 0; i < 256; i++) { setColor(255 - i, i, 0); delay(8); }
  for (int i = 0; i < 256; i++) { setColor(0, 255 - i, i); delay(8); }
  for (int i = 0; i < 256; i++) { setColor(i, 0, 255 - i); delay(8); }
}
`},
  pir: {name: 'Motion alarm (PIR + buzzer)', parts: [P('pir', 70, 15, {pin: 2}), P('buzzer', 85, -20, {pin: 8}), P('led', 65, -20, {pin: 13})], code:
`// Click the PIR sensor to make "motion". The interrupt counts it.
const int PIR = 2, BUZZ = 8, LED = 13;
volatile int events = 0;

void onMotion() {
  events++;
}

void setup() {
  pinMode(PIR, INPUT);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  attachInterrupt(digitalPinToInterrupt(PIR), onMotion, RISING);
}

void loop() {
  if (digitalRead(PIR) == HIGH) {
    digitalWrite(LED, HIGH);
    tone(BUZZ, 1000, 100);
    Serial.print("Motion! events = ");
    Serial.println(events);
    delay(300);
  } else {
    digitalWrite(LED, LOW);
  }
}
`}
};

/* ============================== state ============================== */
let S = EC.store.get('sim.project', null);
if (!S || typeof S.code !== 'string' || !Array.isArray(S.parts)) S = {code: EX.blink.code, parts: EX.blink.parts.map(p => JSON.parse(JSON.stringify(p))), view: '3d'};
let nextId = 1;
const norm = p => { const T = TYPES[p.t]; p.id = p.id || 'p' + (nextId++); p.p = Object.assign({}, T.props, ...T.pins.map(([k, , d]) => ({[k]: d})), p.p); p.state = {}; return p; };
S.parts = S.parts.filter(p => TYPES[p.t]).map(norm);
let saveT = 0;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => EC.store.set('sim.project', {code: S.code, parts: S.parts.map(p => ({t: p.t, id: p.id, x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, r: p.r, p: p.p})), view: S.view}), 300); };

/* ============================== markup ============================== */
v.innerHTML = `
<div class="labbar simbar">
  <button class="btn pri" id="arrun" title="Compile and run (Ctrl+Enter)"><svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg><span>Run</span></button>
  <button class="btn" id="arstop" disabled title="Stop"><svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>Stop</button>
  <select class="inp lsel" id="arex" aria-label="Examples"><option value="">Examples…</option>${Object.entries(EX).map(([k, e]) => `<option value="${k}">${esc(e.name)}</option>`).join('')}</select>
  <button class="btn" id="arcode" aria-pressed="false" title="Show the code of the Arduino (or click the board)"><b>&lt;/&gt;</b> Code</button>
  <button class="btn" id="arview" title="Switch between 3D and top view">3D</button>
  <button class="btn" id="arsnd" aria-pressed="false" title="Buzzer sound">🔇</button>
  <button class="btn" id="ardl" title="Download the sketch (.ino)">⬇ .ino</button>
  <button class="btn" id="arup" title="Open a .ino file">Open</button>
  <button class="btn" id="arhelp" title="What the simulator supports">?</button>
  <span class="lstat" id="arstat" role="status">Ready</span>
  <input type="file" id="arfile" accept=".ino,.cpp,.c,.h,.txt" hidden>
</div>
<div class="cbar simpal"><div class="ctool" id="arpal" aria-label="Parts: drag one onto the bench">${Object.entries(TYPES).map(([k, t]) => `<button class="pal" data-t="${k}" title="${esc(t.name)}" aria-pressed="false"><span class="pthumb" data-th="${k}"></span>${esc(t.name.replace(/ \(.*\)$/, ''))}</button>`).join('')}</div></div>
<div class="tabs ltabs stabs" role="tablist"><button role="tab" data-stab="code">Code</button><button role="tab" data-stab="bench">Circuit</button><button role="tab" data-stab="ser">Serial</button></div>
<div class="simgrid" data-tab="bench">
  <div class="lpane spcode" data-pane="code">
    <div class="lph"><span class="sfile">&lt;/&gt; sketch.ino · Arduino Uno</span><span class="sram" id="arram"></span><button class="xbtn" id="arcclose" aria-label="Hide the code">×</button></div>
    <div class="ledit"><div class="lgut" id="argut" aria-hidden="true"></div><div class="lcode"><pre id="arhl" aria-hidden="true"></pre><textarea id="arsrc" wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Arduino code"></textarea></div></div>
    <div class="serr" id="arerr" role="alert" hidden></div>
  </div>
  <div class="lpane spbench" data-pane="bench">
    <div class="sstage" id="arstage"><div class="sload" id="arload">Loading the 3D bench…</div></div>
    <button class="arcall" id="arcall" hidden aria-label="Write the code of the Arduino"><svg class="arrow" viewBox="0 0 120 80" aria-hidden="true"><path d="M6 74C30 70 60 52 92 18"/><path d="M80 16l13-2-3 13"/></svg><span class="badge"><b>&lt;/&gt;</b><span>Code</span></span></button>
    <div class="sprops" id="arprops" hidden></div>
    <div class="shint" id="arhint"></div>
  </div>
  <div class="lpane spser" data-pane="ser">
    <div class="lph"><span class="sertabs"><button data-ser="mon" aria-pressed="true">Serial Monitor</button><button data-ser="plot" aria-pressed="false">Plotter</button></span><span class="sbaud" id="arbaud"></span><button class="btn sm" id="arlab" title="Send the numbers to the Lab as a matrix and plot them">→ Lab</button><button class="btn sm" id="arclr">Clear</button></div>
    <pre class="sout" id="arout" role="log" aria-live="off" tabindex="0"></pre>
    <canvas class="splot" id="arplot" hidden aria-label="Serial plotter"></canvas>
    <div class="sin"><input class="inp" id="arinp" placeholder="Message to the board" aria-label="Message to the board"><select class="inp lsel" id="areol" aria-label="Line ending"><option value="">No line ending</option><option value="\n" selected>Newline</option><option value="\r">Carriage return</option><option value="\r\n">Both NL &amp; CR</option></select><button class="btn" id="arsend">Send</button></div>
  </div>
</div>`;

const src = $('#arsrc'), hlp = $('#arhl'), gut = $('#argut'), stat = $('#arstat'), errBox = $('#arerr'), sout = $('#arout'), stage = $('#arstage'), props = $('#arprops'), hint = $('#arhint');

/* ---------- editor ---------- */
const KW = new Set('if else for while do switch case default break continue return goto sizeof struct enum typedef class public private const static volatile unsigned signed inline extern true false nullptr NULL new delete using namespace template auto register constexpr'.split(' '));
const TY = new Set('void int long short char float double bool boolean byte word String size_t uint8_t int8_t uint16_t int16_t uint32_t int32_t uint64_t int64_t'.split(' '));
const AR = new Set('HIGH LOW INPUT OUTPUT INPUT_PULLUP LED_BUILTIN A0 A1 A2 A3 A4 A5 Serial setup loop pinMode digitalWrite digitalRead analogWrite analogRead delay delayMicroseconds millis micros map constrain tone noTone pulseIn attachInterrupt'.split(' '));
const sp = (c, s) => `<span class="${c}">${esc(s)}</span>`;
function hl(text){
  let o = '', i = 0, blk = false;
  const lines = text.split('\n');
  for (const l of lines){
    i = 0;
    if (blk){ const e = l.indexOf('*/'); if (e < 0){ o += sp('c', l) + '\n'; continue; } o += sp('c', l.slice(0, e + 2)); i = e + 2; blk = false; }
    if (/^\s*#/.test(l) && i === 0){ const m = /^(\s*#\s*\w+)(.*)$/.exec(l); o += sp('p', m ? m[1] : l) + (m ? esc(m[2]) : '') + '\n'; continue; }
    while (i < l.length){
      const rest = l.slice(i); let m;
      if (rest.startsWith('//')){ o += sp('c', rest); break; }
      if (rest.startsWith('/*')){ const e = rest.indexOf('*/', 2); if (e < 0){ o += sp('c', rest); blk = true; break; } o += sp('c', rest.slice(0, e + 2)); i += e + 2; continue; }
      if ((m = /^"(?:[^"\\]|\\.)*"?/.exec(rest)) && rest[0] === '"'){ o += sp('s', m[0]); i += m[0].length; continue; }
      if ((m = /^'(?:[^'\\]|\\.)*'?/.exec(rest)) && rest[0] === "'"){ o += sp('s', m[0]); i += m[0].length; continue; }
      if ((m = /^[A-Za-z_]\w*/.exec(rest))){ const w = m[0]; o += KW.has(w) ? sp('k', w) : TY.has(w) ? sp('t', w) : AR.has(w) ? sp('a', w) : esc(w); i += w.length; continue; }
      if ((m = /^(0[xXbB][0-9a-fA-F]+|\d+\.?\d*(?:[eE][-+]?\d+)?)[uUlLfF]*/.exec(rest))){ o += sp('n', m[0]); i += m[0].length; continue; }
      o += esc(l[i]); i++;
    }
    o += '\n';
  }
  return o + ' ';
}
let errLine = 0;
function paint(){
  hlp.innerHTML = hl(src.value);
  const n = src.value.split('\n').length; let g = '';
  for (let k = 1; k <= n; k++) g += (k === errLine ? '● ' : '') + k + '\n';
  gut.textContent = g;
  gut.classList.toggle('haserr', !!errLine);
  sync();
}
const sync = () => { hlp.scrollTop = src.scrollTop; hlp.scrollLeft = src.scrollLeft; gut.scrollTop = src.scrollTop; };
src.value = S.code;
src.addEventListener('input', () => { S.code = src.value; if (errLine){ errLine = 0; errBox.hidden = true; } paint(); save(); });
src.addEventListener('scroll', sync);
src.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); run(); return; }
  if (e.key === 'Tab' && !e.shiftKey){ e.preventDefault(); document.execCommand('insertText', false, '  '); return; }
  if (e.key === 'Enter' && !e.shiftKey && !e.altKey){
    const a = src.selectionStart, before = src.value.slice(0, a), line = before.slice(before.lastIndexOf('\n') + 1);
    let ind = (/^\s*/.exec(line) || [''])[0]; if (/\{\s*$/.test(line)) ind += '  ';
    e.preventDefault(); document.execCommand('insertText', false, '\n' + ind);
  }
  if (e.key === '}' ){
    const a = src.selectionStart, before = src.value.slice(0, a), line = before.slice(before.lastIndexOf('\n') + 1);
    if (/^\s+$/.test(line) && line.length >= 2){ e.preventDefault(); src.setSelectionRange(a - 2, a); document.execCommand('insertText', false, '}'); }
  }
});
function showError(msg, line){
  errLine = line || 0;
  errBox.hidden = false; if (!narrow()) grid.classList.add('code'), $('#arcode').setAttribute('aria-pressed', 'true');
  errBox.innerHTML = `<b>${line ? 'line ' + line + ': ' : ''}error:</b> ${esc(msg)}${line ? ' <button class="btn sm" id="argo">Show</button>' : ''}`;
  paint();
  const g = $('#argo'); if (g) g.onclick = () => goLine(line);
}
function goLine(line){
  showTab('code');
  const ls = src.value.split('\n'); let a = 0; for (let i = 0; i < line - 1 && i < ls.length; i++) a += ls[i].length + 1;
  src.focus(); src.setSelectionRange(a, a + (ls[line - 1] || '').length);
  src.scrollTop = Math.max(0, (line - 4) * parseFloat(getComputedStyle(src).lineHeight || 20));
  sync();
}

/* ---------- serial monitor ---------- */
let outBuf = '', outDirty = false;
function serialOut(s){ outBuf += s; if (outBuf.length > 40000) outBuf = outBuf.slice(-30000); outDirty = true; }
function flushOut(){ if (!outDirty) return; outDirty = false; const atEnd = sout.scrollHeight - sout.scrollTop - sout.clientHeight < 40; sout.textContent = outBuf.replace(/\r\n?/g, '\n'); if (atEnd) sout.scrollTop = sout.scrollHeight; }
$('#arclr').onclick = () => { outBuf = ''; outDirty = true; flushOut(); series.length = 0; if (typeof drawPlot === 'function') drawPlot(); };
const send = () => { if (!rt || rt.done){ EC.toast && EC.toast('Run the sketch first'); return; } rt.serialIn($('#arinp').value + $('#areol').value); serialOut(''); $('#arinp').value = ''; };
$('#arsend').onclick = send;
$('#arinp').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); send(); } });

/* ---------- tabs (phones) ---------- */
const grid = v.querySelector('.simgrid');
const narrow = () => matchMedia('(max-width: 760px)').matches;
function showCode(on){
  grid.classList.toggle('code', on); $('#arcode').setAttribute('aria-pressed', String(on));
  if (narrow()) showTab(on ? 'code' : 'bench'); else if (on) setTimeout(() => src.focus({preventScroll: true}), 60);
  dirty = true;
}
function showTab(t){ if (t === 'code' && !narrow()){ showCode(true); return; } grid.dataset.tab = t; grid.classList.toggle('code', t === 'code'); v.querySelectorAll('[data-stab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.stab === t))); if (t === 'bench') resize(); if (t === 'ser') flushOut(); }
v.querySelector('.stabs').addEventListener('click', e => { const b = e.target.closest('[data-stab]'); if (b) showTab(b.dataset.stab); });

/* ============================== 3D ============================== */
let T = null, renderer, scene, camera, raycaster, ready = false, board = {}, dirty = true;
const cam = {yaw: -0.55, pitch: 0.95, dist: 230, tx: 30, tz: 0};
let wires = null, pick = [];
const meshes = new Map();   // part id -> {g, upd, anchors}
let selected = null;

function loadScripts(){
  if (window.THREE3 && EC.inoCC && EC.inoRT) return Promise.resolve();
  const one = f => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = f + VER; s.onload = ok; s.onerror = () => bad(new Error('Could not load ' + f)); document.head.appendChild(s); });
  return (window.THREE3 ? Promise.resolve() : one('vendor/three-sim.min.js')).then(() => EC.inoCC ? 0 : one('js/ino-cc.js')).then(() => EC.inoRT ? 0 : one('js/ino-rt.js'));
}
const theme = () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

function canvasTex(w, h, draw){
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
let glowTex = null;
function glow(color, size){
  if (!glowTex) glowTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const s = new T.Sprite(new T.SpriteMaterial({map: glowTex, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0}));
  s.scale.set(size, size, 1); return s;
}
const mat = (color, o) => new T.MeshStandardMaterial(Object.assign({color, roughness: .6, metalness: .05}, o || {}));
function box(w, h, d, m, x, y, z){ const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x || 0, (y || 0) + h / 2, z || 0); b.castShadow = true; b.receiveShadow = true; return b; }
function cyl(r, h, m, x, y, z, seg){ const c = new T.Mesh(new T.CylinderGeometry(r, r, h, seg || 24), m); c.position.set(x || 0, (y || 0) + h / 2, z || 0); c.castShadow = true; return c; }
function label(text, opt){
  opt = opt || {};
  const fs = 44, pad = 14;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = `600 ${fs}px system-ui, sans-serif`; const w = Math.ceil(g.measureText(text).width) + pad * 2;
  c.width = w; c.height = fs + pad * 2;
  g.font = `600 ${fs}px system-ui, sans-serif`;
  g.fillStyle = opt.bg || 'rgba(10,14,22,.82)'; const r = 16; g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, c.height, r) : g.rect(0, 0, w, c.height); g.fill();
  g.fillStyle = opt.fg || '#e8f1ff'; g.textBaseline = 'middle'; g.fillText(text, pad, c.height / 2 + 2);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({map: t, depthTest: false, transparent: true}));
  const k = (opt.size || 5) / c.height; s.scale.set(w * k, c.height * k, 1); s.renderOrder = 10;
  return s;
}

const labTex = new Map();
// a small flat label lying on the bench (pin names and the Arduino pin they go to)
function flatText(text, size, color){
  const key = text + '|' + (color || '');
  let t = labTex.get(key);
  if (!t){
    const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 40;
    g.font = `700 ${fs}px system-ui, sans-serif`; c.width = Math.ceil(g.measureText(text).width) + 16; c.height = fs + 12;
    g.font = `700 ${fs}px system-ui, sans-serif`; g.fillStyle = 'rgba(8,12,20,.78)'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = color || '#ffe9a8'; g.textBaseline = 'middle'; g.fillText(text, 8, c.height / 2 + 2);
    t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.userData = {w: c.width / c.height}; labTex.set(key, t);
  }
  const h = size || 2.2, m = new T.Mesh(new T.PlaneGeometry(h * t.userData.w, h), new T.MeshBasicMaterial({map: t, transparent: true, depthWrite: false}));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.userData.label = 1;
  return m;
}
function pinLabels(p, M){
  const T2 = TYPES[p.t], list = [];
  T2.pins.forEach(([k, lab]) => { if (M.A[k]) list.push([k, (SHORT[k] !== undefined && SHORT[k] !== '' ? SHORT[k] : lab.split(' ')[0].replace(/[()]/g, '')).slice(0, 6), p.p[k] < 0 ? '' : pinName(p.p[k]), SIGCOL[(p.p[k] + 20) % 20]]); });
  T2.fixed.forEach(([k, w]) => { if (M.A[k]) list.push([k, w === 'GND' ? 'GND' : w === '5V' ? '5V' : w, '', w === 'GND' ? 0x9e9e9e : w === '5V' ? 0xff6b6b : 0x7fd3ff]); });
  const many = list.length > 5;
  const ctr = new T.Vector3(); new T.Box3().setFromObject(M.g).getCenter(ctr); M.g.worldToLocal(ctr);
  for (const [k, name, to, col] of list){
    const a = M.A[k], dir = new T.Vector2(a[0] - ctr.x, a[2] - ctr.z); if (dir.length() < .01) dir.set(0, 1); dir.normalize();
    const txt = to ? `${name} ${to}` : name;
    const m = flatText(txt, many ? 1.9 : 2.6, '#' + new T.Color(col).getHexString());
    const w = m.geometry.parameters.width;
    const off = many ? 2 + w / 2 : 2.2 + w / 2 * Math.abs(dir.x) + 1.1 * Math.abs(dir.y);
    m.position.set(a[0] + dir.x * off, .25, a[2] + dir.y * off);
    if (many){ m.rotation.z = -Math.atan2(dir.y, dir.x); }
    M.g.add(m);
  }
}

/* ---------- the Uno board ---------- */
const HDR = {};
(() => {
  for (let i = 0; i <= 7; i++) HDR[i] = [30.5 - i * 2.54, -24.6];
  for (let i = 8; i <= 13; i++) HDR[i] = [8.6 - (i - 8) * 2.54, -24.6];
  HDR.GNDT = [8.6 - 6 * 2.54, -24.6]; HDR.AREF = [8.6 - 7 * 2.54, -24.6]; HDR.SDAT = [8.6 - 8 * 2.54, -24.6]; HDR.SCLT = [8.6 - 9 * 2.54, -24.6];
  const pw = ['NC', 'IOREF', 'RESET', '3V3', '5V', 'GND', 'GND2', 'VIN'];
  pw.forEach((n, i) => { HDR[n] = [-9.3 + i * 2.54, 24.6]; });
  for (let i = 0; i < 6; i++) HDR[14 + i] = [11.5 + i * 2.54, 24.6];
  HDR.SDA = HDR[18]; HDR.SCL = HDR[19];
})();
function buildBoard(){
  const g = new T.Group();
  const tex = canvasTex(1372, 1066, (c, w, h) => {
    const k = w / 68.6, X = x => (x + 34.3) * k, Z = z => (z + 26.65) * k;
    c.fillStyle = '#00707f'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 3;
    for (let i = 0; i < 26; i++){ c.beginPath(); c.moveTo(X(-20 + i * 2), Z(-10)); c.bezierCurveTo(X(-10 + i), Z(0), X(i * 1.4), Z(5), X(-25 + i * 2.6), Z(20)); c.stroke(); }
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 120px system-ui, sans-serif'; c.fillText('UNO', X(-2), Z(-3));
    c.font = 'bold 54px system-ui, sans-serif'; c.fillText('ARDUINO', X(-2), Z(4.8));
    c.font = '34px system-ui, sans-serif';
    for (let i = 0; i <= 13; i++){ c.save(); c.translate(X(HDR[i][0]), Z(-20.4)); c.rotate(-Math.PI / 2); c.fillText(String(i) + (PWMS.has(i) ? '~' : ''), 0, 0); c.restore(); }
    [['GND', 'GNDT'], ['AREF', 'AREF'], ['SDA', 'SDAT'], ['SCL', 'SCLT']].forEach(([t, k2]) => { c.save(); c.translate(X(HDR[k2][0]), Z(-19.6)); c.rotate(-Math.PI / 2); c.fillText(t, 0, 0); c.restore(); });
    ['IOREF', 'RESET', '3.3V', '5V', 'GND', 'GND', 'VIN'].forEach((t, i) => { c.save(); c.translate(X(HDR[['IOREF', 'RESET', '3V3', '5V', 'GND', 'GND2', 'VIN'][i]][0]), Z(19.4)); c.rotate(-Math.PI / 2); c.fillText(t, 0, 0); c.restore(); });
    for (let i = 0; i < 6; i++){ c.save(); c.translate(X(HDR[14 + i][0]), Z(20.2)); c.rotate(-Math.PI / 2); c.fillText('A' + i, 0, 0); c.restore(); }
    c.font = 'bold 36px system-ui'; c.fillText('DIGITAL (PWM~)', X(12), Z(-16.5)); c.fillText('POWER', X(-1), Z(15.6)); c.fillText('ANALOG IN', X(18), Z(15.6));
    c.fillText('L', X(-6.2), Z(-14)); c.fillText('TX', X(-6.6), Z(-10.2)); c.fillText('RX', X(-6.6), Z(-7.6)); c.fillText('ON', X(24.5), Z(-9.5));
    c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(X(-33.6), Z(-26), X(33.6) - X(-33.6), Z(26) - Z(-26));
  });
  const pcbM = [mat(0x00707f), mat(0x00707f), new T.MeshStandardMaterial({map: tex, roughness: .55}), mat(0x004a55), mat(0x00707f), mat(0x00707f)];
  const pcb = new T.Mesh(new T.BoxGeometry(68.6, 1.6, 53.3), pcbM); pcb.position.y = .8; pcb.receiveShadow = true; pcb.castShadow = true; g.add(pcb);
  const black = mat(0x141414, {roughness: .8}), metal = mat(0xc9ccd1, {metalness: .85, roughness: .3});
  // headers
  const H = (x0, x1, z) => { const hb = box(x1 - x0 + 2.54, 8.5, 2.54, black, (x0 + x1) / 2, 1.6, z); g.add(hb); };
  H(HDR[7][0], HDR[0][0], -24.6); H(HDR.SCLT[0], HDR[8][0], -24.6); H(HDR.NC[0], HDR.VIN[0], 24.6); H(HDR[14][0], HDR[19][0], 24.6);
  // holes
  const holeM = mat(0x050505); const holeG = new T.BoxGeometry(1, .2, 1);
  Object.values(HDR).forEach(([x, z]) => { const h = new T.Mesh(holeG, holeM); h.position.set(x, 10.15, z); g.add(h); });
  g.add(box(16, 11, 12, metal, -36, 1.6, -13.5));       // USB
  g.add(box(14, 11, 9, black, -36.5, 1.6, 15.5));        // power jack
  const chip = box(35, 3.5, 7.6, mat(0x1c1c1e, {roughness: .5}), 9, 1.6, 8); g.add(chip);
  for (let i = 0; i < 14; i++){ g.add(box(.5, 2.6, 1.2, metal, -6.7 + i * 2.54 * .97, 1, 3.6)); g.add(box(.5, 2.6, 1.2, metal, -6.7 + i * 2.54 * .97, 1, 12.4)); }
  g.add(box(6, 3, 6, metal, -27, 1.6, -22));             // reset button
  g.add(cyl(1.6, 1.5, mat(0xb83232), -27, 4.6, -22));
  g.add(box(11, 3.5, 4.5, metal, -20, 1.6, 0));         // crystal
  g.add(cyl(3.2, 9, mat(0x2a2a2a), -24, 1.6, 10)); g.add(cyl(3.2, 9, mat(0x2a2a2a), -16, 1.6, 15));   // capacitors
  const led = (x, z, col) => { const m = mat(0x333333, {emissive: col, emissiveIntensity: 0}); const b = box(1.8, 1, 1, m, x, 1.6, z); g.add(b); const s = glow(col, 10); s.position.set(x, 4, z); g.add(s); return {m, s}; };
  board.L = led(-3.3, -14, 0xffb020); board.TX = led(-3.3, -10.2, 0xffb020); board.RX = led(-3.3, -7.6, 0xffb020); board.ON = led(21, -9.5, 0x30ff60);
  board.ON.m.emissiveIntensity = 2; board.ON.s.material.opacity = .5;
  g.add(box(6, 1.2, 6, black, 22, 1.6, -15));            // usb chip
  return g;
}
const PWMS = new Set([3, 5, 6, 9, 10, 11]);
function hdrPos(key){ const h = HDR[key]; return new T.Vector3(h[0], 10.2, h[1]); }

/* ---------- the bench and the breadboard ---------- */
const BB = {x: 105, z: 5, w: 82, d: 55, h: 8.5};
const heightAt = (x, z) => (Math.abs(x - BB.x) < BB.w / 2 && Math.abs(z - BB.z) < BB.d / 2) ? BB.h : 0;
function buildBench(){
  const g = new T.Group();
  const tg = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#1b2330'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,160,220,.10)'; c.lineWidth = 2; for (let i = 0; i <= w; i += 32){ c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } });
  tg.wrapS = tg.wrapT = 1000; tg.repeat.set(4, 4);
  const table = new T.Mesh(new T.PlaneGeometry(1200, 1200), new T.MeshStandardMaterial({map: tg, roughness: .95}));
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true; table.name = 'table'; g.add(table);
  board.table = table;
  const bt = canvasTex(1640, 1100, (c, w, h) => {
    c.fillStyle = '#f2f0ea'; c.fillRect(0, 0, w, h);
    const k = w / BB.w;
    c.fillStyle = '#d9d6cc'; c.fillRect(0, h / 2 - 3.2 * k / 2, w, 3.2 * k);
    c.fillStyle = '#2b2b2b';
    for (let col = 0; col < 30; col++) for (let row = 0; row < 10; row++){
      const x = (5 + col * 2.54) * k, z = (12.5 + row * 2.54 + (row >= 5 ? 3.5 : 0)) * k;
      c.fillRect(x - 6, z - 6, 12, 12);
    }
    for (const zz of [3.2, 5.74, BB.d - 5.74, BB.d - 3.2]) for (let col = 0; col < 25; col++){ if (col % 6 === 5) continue; c.fillRect((7 + col * 2.8) * k - 6, zz * k - 6, 12, 12); }
    c.fillStyle = '#d33'; c.fillRect(4 * k, 1.4 * k, (BB.w - 8) * k, 4); c.fillRect(4 * k, (BB.d - 1.4) * k, (BB.w - 8) * k, 4);
    c.fillStyle = '#33d'; c.fillRect(4 * k, 7.6 * k, (BB.w - 8) * k, 4); c.fillRect(4 * k, (BB.d - 7.6) * k, (BB.w - 8) * k, 4);
  });
  const bbm = [mat(0xe9e6de), mat(0xe9e6de), new T.MeshStandardMaterial({map: bt, roughness: .8}), mat(0xd8d5cc), mat(0xe9e6de), mat(0xe9e6de)];
  const bb = new T.Mesh(new T.BoxGeometry(BB.w, BB.h, BB.d), bbm); bb.position.set(BB.x, BB.h / 2, BB.z); bb.receiveShadow = true; bb.castShadow = true; g.add(bb);
  return g;
}

/* ---------- part meshes ---------- */
function ledMesh(color){
  const g = new T.Group(), metal = mat(0xb8bcc4, {metalness: .8, roughness: .35});
  g.add(box(.5, 6, .5, metal, -1.27, 0, 0)); g.add(box(.5, 5, .5, metal, 1.27, 0, 0));
  const m = new T.MeshStandardMaterial({color, transparent: true, opacity: .85, roughness: .25, emissive: color, emissiveIntensity: 0});
  const body = cyl(2.5, 5, m, 0, 5, 0); g.add(body);
  const dome = new T.Mesh(new T.SphereGeometry(2.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m); dome.position.y = 10; g.add(dome);
  g.add(cyl(2.9, .8, m, 0, 5, 0));
  const s = glow(color, 26); s.position.y = 9; g.add(s);
  return {g, m, s, body};
}
function buildPart(p){
  const g = new T.Group(); const A = {}; let upd = () => {}; const hit = [];
  const black = mat(0x1a1a1a, {roughness: .7}), metal = mat(0xb8bcc4, {metalness: .8, roughness: .35});
  const pcb = c => mat(c, {roughness: .6});
  const addHit = (m, role) => { m.userData = {part: p, role}; hit.push(m); };
  switch (p.t){
    case 'led': {
      const L = ledMesh(LEDCOL[p.p.color] || LEDCOL.red); g.add(L.g); addHit(L.body, 'body');
      A.pin = [-1.27, 0, 0]; A.k = [1.27, 0, 0];
      upd = (r) => { const b = r ? Math.max(0, r.pinOut(p.p.pin) || 0) : 0; L.m.emissiveIntensity = b * 2.2; L.s.material.opacity = b * .9; };
      break;
    }
    case 'rgb': {
      const m = new T.MeshStandardMaterial({color: 0xf4f4f4, transparent: true, opacity: .8, roughness: .3, emissive: 0x000000});
      [-1.9, -.63, .63, 1.9].forEach(x => g.add(box(.5, 5.5, .5, metal, x, 0, 0)));
      const body = cyl(2.6, 5, m, 0, 5, 0); g.add(body); const d = new T.Mesh(new T.SphereGeometry(2.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m); d.position.y = 10; g.add(d);
      const s = glow(0xffffff, 30); s.position.y = 9; g.add(s); addHit(body, 'body');
      A.r = [-1.9, 0, 0]; A.k = [-.63, 0, 0]; A.g = [.63, 0, 0]; A.b = [1.9, 0, 0];
      upd = (r) => { const R = r ? Math.max(0, r.pinOut(p.p.r) || 0) : 0, G = r ? Math.max(0, r.pinOut(p.p.g) || 0) : 0, B = r ? Math.max(0, r.pinOut(p.p.b) || 0) : 0; const c = new T.Color(R, G, B); m.emissive.copy(c); m.emissiveIntensity = 1.6; s.material.color.copy(c); s.material.opacity = Math.max(R, G, B) * .9; };
      break;
    }
    case 'button': {
      const base = box(12, 3.5, 12, black, 0, 0, 0); g.add(base); addHit(base, 'press');
      [[-6, -4.5], [6, -4.5], [-6, 4.5], [6, 4.5]].forEach(([x, z]) => g.add(box(1, 1, .6, metal, x, 0, z)));
      g.add(box(10, .4, 10, metal, 0, 3.5, 0));
      const capCol = {red: 0xd83030, blue: 0x2f6fe0, green: 0x22a050, yellow: 0xe8c020, black: 0x222222, white: 0xeeeeee}[p.p.color] || 0xd83030;
      const cap = cyl(3.4, 3, mat(capCol, {roughness: .4}), 0, 3.6, 0); g.add(cap); addHit(cap, 'press');
      A.pin = [-6, 0, -4.5]; A.o = [6, 0, 4.5];
      upd = () => { cap.position.y = 3.6 + 1.5 - (p.state.down ? 1.2 : 0); };
      break;
    }
    case 'switch': {
      const base = box(12, 5, 6, mat(0x2050a0), 0, 0, 0); g.add(base); addHit(base, 'toggle');
      const lever = box(3, 4, 2.6, mat(0x222222), 0, 5, 0); g.add(lever); addHit(lever, 'toggle');
      [-2.54, 0, 2.54].forEach(x => g.add(box(.6, 3, .6, metal, x, -1, 0)));
      A.pin = [0, 0, 0]; A.o = [-2.54, 0, 0];
      upd = () => { lever.position.x = p.p.on ? 2.8 : -2.8; };
      break;
    }
    case 'pot': {
      g.add(box(10, 5, 10, mat(0x1f4fb0), 0, 0, 0));
      const sh = cyl(1.6, 5, metal, 0, 5, 0); g.add(sh);
      const knob = new T.Group(); knob.position.y = 10;
      const kb = cyl(5, 6, mat(0x2a2a2a, {roughness: .5}), 0, 0, 0); knob.add(kb);
      knob.add(box(1, .4, 4.4, mat(0xffffff), 0, 6, -2.4)); g.add(knob); addHit(kb, 'knob');
      [-2.54, 0, 2.54].forEach(x => g.add(box(.6, 2, .6, metal, x, -1, 5.2)));
      A.a = [-2.54, 0, 5.2]; A.pin = [0, 0, 5.2]; A.b = [2.54, 0, 5.2];
      upd = () => { knob.rotation.y = (0.5 - p.p.value) * Math.PI * 1.5; };
      break;
    }
    case 'ldr': case 'tmp36': case 'dht': case 'pir': {
      if (p.t === 'ldr'){
        const b = box(12, 1.6, 8, pcb(0x1d3d8a), 0, 0, 0); g.add(b); addHit(b, 'body');
        const t = canvasTex(128, 128, c => { c.fillStyle = '#d9b27a'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#a0281e'; c.lineWidth = 9; c.beginPath(); for (let i = 0; i < 7; i++){ const y = 24 + i * 13; c.moveTo(24, y); c.lineTo(104, y); } c.stroke(); });
        const d = new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 1.4, 24), [mat(0xd9b27a), new T.MeshStandardMaterial({map: t}), mat(0xd9b27a)]); d.position.set(-2, 2.3, 0); g.add(d);
        A.pin = [-5, 0, 3]; A.g = [5, 0, 3]; A.v = [5, 0, -3];
      } else if (p.t === 'tmp36'){
        const b = new T.Mesh(new T.CylinderGeometry(2.4, 2.4, 5, 24, 1, false, 0, Math.PI), black); b.position.y = 6; b.rotation.y = Math.PI / 2; g.add(b); addHit(b, 'body');
        g.add(box(4.8, 5, .1, black, 0, 3.5, 0));
        [-1.27, 0, 1.27].forEach(x => g.add(box(.45, 4, .45, metal, x, 0, 0)));
        A.v = [-1.27, 0, 0]; A.pin = [0, 0, 0]; A.g = [1.27, 0, 0];
      } else if (p.t === 'dht'){
        const b = box(15, 7.7, 25, mat(0xf2f2f2), 0, 0, 0); g.add(b); addHit(b, 'body');
        for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) g.add(box(2, .3, 2.2, mat(0x9aa0a6), -4.5 + j * 3, 7.7, -8 + i * 3.4));
        [-3.81, -1.27, 1.27, 3.81].forEach(x => g.add(box(.5, 4, .5, metal, x, 0, 12.5)));
        A.v = [-3.81, 0, 12.5]; A.pin = [-1.27, 0, 12.5]; A.g = [3.81, 0, 12.5];
      } else {
        const b = box(24, 1.6, 32, pcb(0x1e6b33), 0, 0, 0); g.add(b); addHit(b, 'motion');
        const dome = new T.Mesh(new T.SphereGeometry(11, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf6f6f2, {roughness: .3, transparent: true, opacity: .95})); dome.position.y = 1.6; dome.castShadow = true; g.add(dome); addHit(dome, 'motion');
        [-2.54, 0, 2.54].forEach(x => g.add(box(.6, 2, .6, metal, x, -1, 15)));
        A.v = [-2.54, 0, 15]; A.pin = [0, 0, 15]; A.g = [2.54, 0, 15];
        const s = glow(0xff4040, 18); s.position.set(0, 14, 0); g.add(s);
        upd = () => { s.material.opacity = p.state.motion ? .9 : 0; };
      }
      break;
    }
    case 'buzzer': {
      const b = cyl(6, 8, black, 0, 0, 0); g.add(b); addHit(b, 'body');
      g.add(cyl(1, .4, mat(0x050505), 0, 8, 0));
      g.add(box(.5, 3, .5, metal, -3.25, -2, 0)); g.add(box(.5, 3, .5, metal, 3.25, -2, 0));
      const rings = [];
      for (let i = 0; i < 3; i++){ const r = new T.Mesh(new T.TorusGeometry(7 + i * 3, .35, 6, 40), new T.MeshBasicMaterial({color: 0x7fd0ff, transparent: true, opacity: 0})); r.rotation.x = Math.PI / 2; r.position.y = 9; g.add(r); rings.push(r); }
      A.pin = [-3.25, 0, 0]; A.k = [3.25, 0, 0];
      upd = (r, t) => { const on = r && (r.pins[p.p.pin].tone || r.pinOut(p.p.pin) === 1); rings.forEach((m, i) => { const ph = ((t / 300) + i / 3) % 1; m.material.opacity = on ? (1 - ph) * .7 : 0; m.scale.setScalar(.6 + ph * .8); }); };
      break;
    }
    case 'servo': {
      const blue = mat(0x2a5bd7, {roughness: .45});
      const b = box(23, 22, 12, blue, 0, 0, 0); g.add(b); addHit(b, 'body');
      g.add(box(32, 2.5, 12, blue, 0, 15, 0));
      g.add(cyl(6, 4, blue, -5.5, 22, 0));
      const horn = new T.Group(); horn.position.set(-5.5, 26, 0);
      horn.add(cyl(2.8, 2, mat(0xf2f2f2), 0, 0, 0)); horn.add(box(18, 1.8, 4.5, mat(0xf2f2f2), 6, .1, 0)); g.add(horn);
      A.g = [12, 0, 4]; A.v = [12, 0, 6]; A.pin = [12, 0, 8];
      g.add(box(4, 3, 3, mat(0x5a3a1a), 12, 0, 6));
      upd = (r) => { const d = r && r.devices.find(d => d.type === 'servo' && d.pin === p.p.pin && d.on); const a = d ? d.angle : 90; horn.rotation.y = (a - 90) * Math.PI / 180; p.state.angle = d ? Math.round(a) : null; };
      break;
    }
    case 'lcd': case 'lcdi2c': {
      const big = p.p.rows === 4, W = big ? 98 : 80, D = big ? 60 : 36, sw = big ? 76 : 64.5, sd = big ? 26 : 16;
      const b = box(W, 1.6, D, pcb(0x1f7a3a), 0, 0, 0); g.add(b); addHit(b, 'body');
      g.add(box(sw + 7, 6, sd + 8, mat(0x141414), 0, 1.6, 0));
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * sd / sw);
      const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.minFilter = T.LinearFilter;
      const scr = new T.Mesh(new T.PlaneGeometry(sw, sd), new T.MeshBasicMaterial({map: tex})); scr.rotation.x = -Math.PI / 2; scr.position.y = 7.7; g.add(scr);
      if (p.t === 'lcdi2c'){ g.add(box(4, 9, 10.2, black, -W / 2 - 1, -1, 0)); A.g = [-W / 2 - 1, 0, -3.81]; A.v = [-W / 2 - 1, 0, -1.27]; A.sda = [-W / 2 - 1, 0, 1.27]; A.scl = [-W / 2 - 1, 0, 3.81]; }
      else { const xs = k => -W / 2 + 8 + k * 2.54; const NM = ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K']; for (let k = 0; k < 16; k++){ g.add(box(1, 2.5, 1, metal, xs(k), 1.6, -D / 2 + 2.5)); const t = flatText(NM[k], 1.1, '#d7f5c8'); t.position.set(xs(k), 1.7, -D / 2 + 5.6); t.rotation.z = Math.PI / 2; g.add(t); } A.g = [xs(0), 0, -D / 2 + 2.5]; A.v = [xs(1), 0, -D / 2 + 2.5]; A.rs = [xs(3), 0, -D / 2 + 2.5]; A.en = [xs(5), 0, -D / 2 + 2.5]; A.d4 = [xs(10), 0, -D / 2 + 2.5]; A.d5 = [xs(11), 0, -D / 2 + 2.5]; A.d6 = [xs(12), 0, -D / 2 + 2.5]; A.d7 = [xs(13), 0, -D / 2 + 2.5]; }
      let lastKey = '';
      upd = (r, t) => {
        const d = matchDev(r, p);
        const blink = Math.floor(t / 500) % 2;
        const key = d ? Array.from(d.ddram).join(',') + d.shift + '|' + d.light + d.on + d.cursor + d.blink + (d.blink || d.cursor ? blink + ',' + d.ac : '') + d.cg.map(x => x.join('')).join('') : 'none' + (r ? 1 : 0);
        if (key === lastKey) return; lastKey = key;
        drawLCD(cv, d, p.p.cols, p.p.rows, blink, !!r);
        tex.needsUpdate = true; dirty = true;
      };
      break;
    }
    case 'oled': {
      const b = box(27, 1.6, 27, pcb(0x14325c), 0, 0, 0); g.add(b); addHit(b, 'body');
      g.add(box(26, 1.6, 15, mat(0x050505), 0, 1.6, -2));
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
      const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.magFilter = T.NearestFilter; tex.minFilter = T.LinearFilter;
      const scr = new T.Mesh(new T.PlaneGeometry(24, 12), new T.MeshBasicMaterial({map: tex})); scr.rotation.x = -Math.PI / 2; scr.position.set(0, 3.25, -2); g.add(scr);
      [-3.81, -1.27, 1.27, 3.81].forEach(x => g.add(box(1, 2.5, 1, metal, x, 1.6, 11.5)));
      A.g = [-3.81, 0, 11.5]; A.v = [-1.27, 0, 11.5]; A.scl = [1.27, 0, 11.5]; A.sda = [3.81, 0, 11.5];
      const ctx = cv.getContext('2d'), img = ctx.createImageData(128, 64); let lastF = -1;
      upd = (r) => {
        const d = matchDev(r, p);
        const f = d ? d.frames * 2 + d.inv : -2; if (f === lastF) return; lastF = f;
        const on = [120, 210, 255], off = [4, 8, 14];
        for (let i = 0; i < 128 * 64; i++){ let px = 0; if (d && d.w === 128){ const x = i % 128, y = (i / 128) | 0; if (y < d.h) px = d.shown[y * 128 + x]; } if (d && d.inv) px ^= 1; const c = px ? on : off; img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255; }
        ctx.putImageData(img, 0, 0); tex.needsUpdate = true; dirty = true;
      };
      break;
    }
    case 'neo': {
      const n = Math.max(1, Math.min(60, p.p.n | 0)), ring = p.p.shape !== 'strip';
      const R = ring ? Math.max(12, n * 1.35) : 0;
      if (ring){ const rg = new T.Mesh(new T.CylinderGeometry(R + 4, R + 4, 1.6, 48, 1, true), black); const top = new T.Mesh(new T.RingGeometry(R - 4, R + 4, 48), black); top.rotation.x = -Math.PI / 2; top.position.y = 1.65; rg.position.y = .8; g.add(rg); g.add(top); addHit(top, 'body'); A.pin = [0, 0, R + 3]; A.v = [-2.54, 0, R + 3]; A.g = [2.54, 0, R + 3]; }
      else { const len = n * 7 + 4; const st = box(len, 1.6, 10, black, 0, 0, 0); g.add(st); addHit(st, 'body'); A.pin = [-len / 2, 0, 0]; A.v = [-len / 2, 0, -3]; A.g = [-len / 2, 0, 3]; }
      const leds = [];
      for (let i = 0; i < n; i++){
        const a = ring ? -Math.PI / 2 + i / n * Math.PI * 2 : 0, x = ring ? Math.cos(a) * R : -n * 3.5 + 3.5 + i * 7, z = ring ? Math.sin(a) * R : 0;
        const m = new T.MeshStandardMaterial({color: 0xf6f6f6, emissive: 0, roughness: .3});
        const l = box(5, 1.6, 5, m, x, 1.6, z); g.add(l);
        const s = glow(0xffffff, 16); s.position.set(x, 5, z); g.add(s); leds.push({m, s});
      }
      upd = (r) => {
        const d = r && r.devices.find(d => d.type === 'neo' && d.pin === p.p.pin);
        leds.forEach((L, i) => { const c = d && i < d.n ? d.shown[i] : 0; const col = new T.Color(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255); L.m.emissive.copy(col); L.m.emissiveIntensity = 1.5; L.s.material.color.copy(col); L.s.material.opacity = Math.max(col.r, col.g, col.b) * .9; });
      };
      break;
    }
    case 'sonar': {
      const b = box(45, 20, 1.6, pcb(0x1d4fa0), 0, 0, 0); g.add(b); addHit(b, 'body');
      const can = mat(0xd8dade, {metalness: .7, roughness: .35});
      [-13, 13].forEach(x => { const c = new T.Mesh(new T.CylinderGeometry(8, 8, 12, 32), can); c.rotation.x = Math.PI / 2; c.position.set(x, 10, -6.8); c.castShadow = true; g.add(c); const m = new T.Mesh(new T.CircleGeometry(6.5, 32), mat(0x333333)); m.position.set(x, 10, -12.85); m.rotation.y = Math.PI; g.add(m); });
      [-3.81, -1.27, 1.27, 3.81].forEach(x => g.add(box(.6, 3, .6, metal, x, 0, 1.8)));
      A.v = [-3.81, 0, 2]; A.trig = [-1.27, 0, 2]; A.echo = [1.27, 0, 2]; A.g = [3.81, 0, 2];
      const tag = label('100 cm', {size: 6}); tag.position.set(0, 30, -14); g.add(tag);
      let last = null;
      upd = () => { if (last === p.p.cm) return; last = p.p.cm; const nt = label(p.p.cm + ' cm', {size: 6}); tag.material.map.dispose(); tag.material.map = nt.material.map; tag.scale.copy(nt.scale); dirty = true; };
      break;
    }
    case 'seg7': {
      const b = box(12.7, 8, 19, mat(0x161616), 0, 0, 0); g.add(b); addHit(b, 'body');
      const segs = {}; const S2 = (k, w, d, x, z) => { const m = mat(0x2a1010, {emissive: 0xff2a2a, emissiveIntensity: 0}); const s = box(w, .3, d, m, x, 8, z); g.add(s); segs[k] = m; };
      S2('a', 5, 1, 0, -6.5); S2('b', 1, 5.6, 3, -3.4); S2('c', 1, 5.6, 3, 3.4); S2('d', 5, 1, 0, 6.5); S2('e', 1, 5.6, -3, 3.4); S2('f', 1, 5.6, -3, -3.4); S2('g', 5, 1, 0, 0); S2('dp', 1.2, 1.2, 5, 7.2);
      const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'];
      keys.forEach((k, i) => { A[k] = [-5.6 + i * 1.4, 0, -10.5]; g.add(box(.5, 1, .5, metal, -5.6 + i * 1.4, 0, -10.5)); });
      A.k = [5.6, 0, -10.5]; g.add(box(.5, 1, .5, metal, 5.6, 0, -10.5));
      upd = (r) => { keys.forEach(k => { let on = r ? r.pinOut(p.p[k]) : null; on = on === null ? 0 : on; if (p.p.common === 'anode') on = 1 - on; segs[k].emissiveIntensity = on * 2.4; }); };
      break;
    }
    case 'joystick': {
      const b = box(26, 1.6, 34, pcb(0x1b1b1f), 0, 0, 0); g.add(b);
      g.add(box(18, 6, 18, mat(0x2a2a2e), 0, 1.6, -3));
      const stick = new T.Group(); stick.position.set(0, 7.6, -3);
      const sh = cyl(1.4, 8, metal, 0, 0, 0); stick.add(sh);
      const cap = new T.Mesh(new T.SphereGeometry(6.5, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x222222, {roughness: .5})); cap.position.y = 8; cap.scale.y = .7; stick.add(cap); g.add(stick);
      cap.userData = {part: p, role: 'stick'}; hit.push(cap); addHit(b, 'body');
      ['g', 'v', 'x', 'y', 'sw'].forEach((k, i) => { const x = -5.08 + i * 2.54; g.add(box(.6, 2, .6, metal, x, -1, 16)); A[k] = [x, 0, 16]; });
      upd = () => { stick.rotation.z = (p.p.jx - .5) * -0.9; stick.rotation.x = (p.p.jy - .5) * 0.9; cap.position.y = 8 - (p.state.down ? 1.2 : 0); };
      break;
    }
    case 'slidepot': {
      const b = box(45, 3, 9, mat(0x1c1c20), 0, 0, 0); g.add(b); addHit(b, 'body');
      g.add(box(36, .4, 1.4, mat(0x050505), 0, 3, 0));
      const k = box(6, 6, 8, mat(0xe0e0e0, {roughness: .4}), 0, 3, 0); g.add(k); addHit(k, 'slide');
      A.a = [-21, 0, 3]; A.pin = [-21, 0, 0]; A.b = [21, 0, 3];
      [-21, 21].forEach(x => g.add(box(.6, 2, .6, metal, x, -1, 3))); g.add(box(.6, 2, .6, metal, -21, -1, 0));
      upd = () => { k.position.x = (p.p.value - .5) * 34; };
      break;
    }
    case 'ir': case 'mq2': case 'soil': case 'relay': {
      const col = {ir: 0x1d3d8a, mq2: 0x1d3d8a, soil: 0x6d1b1b, relay: 0x1d4f8a}[p.t];
      if (p.t === 'soil'){
        const b = box(20, 1.6, 16, pcb(col), 0, 0, -8), pr = box(14, 1.6, 40, pcb(0x9a6b1b), 0, 0, 20); g.add(b); g.add(pr); addHit(b, 'body'); addHit(pr, 'body');
        g.add(box(3, .1, 34, mat(0xd9c07a, {metalness: .6}), -4, 1.6, 22)); g.add(box(3, .1, 34, mat(0xd9c07a, {metalness: .6}), 4, 1.6, 22));
        A.v = [-2.54, 0, -14]; A.g = [0, 0, -14]; A.pin = [2.54, 0, -14];
      } else {
        const b = box(32, 1.6, 15, pcb(col), 0, 0, 0); g.add(b); addHit(b, p.t === 'ir' ? 'near' : 'body');
        if (p.t === 'ir'){ [-6, 6].forEach((x, i) => { const c = cyl(2.5, 6, mat(i ? 0x111111 : 0xdedede, {roughness: .3}), 13, 1.6, x); c.rotation.z = Math.PI / 2; c.position.set(16, 4, x); g.add(c); }); }
        if (p.t === 'mq2'){ const c = cyl(9, 9, mat(0xc0c4cc, {metalness: .7, roughness: .4}), 4, 1.6, 0); g.add(c); g.add(cyl(7, .4, mat(0x8a8a8a), 4, 10.6, 0)); }
        if (p.t === 'relay'){ g.add(box(19, 15, 15, mat(0x1e5ed0, {roughness: .35}), 3, 1.6, 0)); g.add(box(8, 10, 12, mat(0x2aa04a), 13, 1.6, 0)); }
        const led = new T.MeshStandardMaterial({color: 0x330000, emissive: 0xff2a2a, emissiveIntensity: 0}); g.add(box(1.6, 1, 1, led, -10, 1.6, -5));
        const s = glow(0xff3030, 9); s.position.set(-10, 4, -5); g.add(s);
        [-2.54, 0, 2.54].forEach((x, i) => { g.add(box(.6, 2, .6, metal, -16, -1, x)); A[['v', 'g', 'pin'][i]] = [-16, 0, x]; });
        upd = (r) => {
          let on = 0;
          if (p.t === 'ir') on = p.p.near ? 1 : 0;
          if (p.t === 'mq2') on = p.p.ppm > 1000 ? 1 : 0;
          if (p.t === 'relay') on = r && r.pinOut(p.p.pin) === 1 ? 1 : 0;
          led.emissiveIntensity = on * 3; s.material.opacity = on * .8;
          if (p.t === 'relay' && on !== p.state.on){ p.state.on = on; }
        };
      }
      break;
    }
    case 'motor': {
      const b = box(22, 1.6, 22, pcb(0xb02a2a), 0, 0, 0); g.add(b); addHit(b, 'body');
      g.add(box(8, 3, 8, mat(0x111111), -4, 1.6, 0));
      const can = new T.Mesh(new T.CylinderGeometry(10, 10, 24, 32), mat(0xd0d4da, {metalness: .7, roughness: .35})); can.rotation.z = Math.PI / 2; can.position.set(14, 11, 0); can.castShadow = true; g.add(can);
      const rot = new T.Group(); rot.position.set(30, 11, 0);
      { const sh = new T.Mesh(new T.CylinderGeometry(1, 1, 8, 12), metal); sh.rotation.z = Math.PI / 2; rot.add(sh); }
      const fan = new T.Group(); fan.position.x = 4;
      for (let i = 0; i < 3; i++){ const bl = box(1, 18, 4, mat(0xffc107, {roughness: .5}), 0, 0, 0); bl.position.y = 0; bl.geometry.translate(0, 9, 0); bl.rotation.x = i * Math.PI * 2 / 3; fan.add(bl); }
      rot.add(fan); g.add(rot);
      A.pin = [-9, 0, -2.54]; A.k = [-9, 0, 2.54];
      let ang = 0, lastT = 0;
      upd = (r, t) => { const sp = r ? Math.max(0, r.pinOut(p.p.pin) || 0) : 0; const dt = lastT ? Math.min(100, t - lastT) : 0; lastT = t; ang += sp * dt * .03; fan.rotation.x = ang; p.state.rpm = Math.round(sp * 9000); if (sp) dirty = true; };
      break;
    }
    case 'ledbar': {
      const b = box(25, 8, 10, mat(0x1a1a1a), 0, 0, 0); g.add(b); addHit(b, 'body');
      const ms = [];
      for (let i = 0; i < 10; i++){ const m = mat(0x301010, {emissive: LEDCOL[p.p.color] || LEDCOL.red, emissiveIntensity: 0}); g.add(box(1.6, .3, 7, m, -11.4 + i * 2.54, 8, 0)); ms.push(m); g.add(box(.5, 2, .5, metal, -11.4 + i * 2.54, -1, -6)); A['l' + (i + 1)] = [-11.4 + i * 2.54, 0, -6]; }
      A.k = [0, 0, 6]; g.add(box(.5, 2, .5, metal, 0, -1, 6));
      upd = (r) => { ms.forEach((m, i) => { const v = r ? Math.max(0, r.pinOut(p.p['l' + (i + 1)]) || 0) : 0; m.emissiveIntensity = v * 2.6; }); };
      break;
    }
    case 'sr595': {
      const b = box(24, 1.6, 30, pcb(0x14325c), 0, 0, 0); g.add(b); addHit(b, 'body');
      const chip = box(20, 3.5, 7, mat(0x1c1c1e, {roughness: .5}), 0, 1.6, -8); g.add(chip);
      { const t = flatText('74HC595', 2, '#cfd8dc'); t.position.set(0, 1.85, 0); chip.add(t); }
      for (let i = 0; i < 8; i++){ g.add(box(.5, 1.8, 1, metal, -8.9 + i * 2.54, 1, -12)); g.add(box(.5, 1.8, 1, metal, -8.9 + i * 2.54, 1, -4)); }
      const ms = [];
      for (let i = 0; i < 8; i++){ const m = mat(0x301010, {emissive: 0xff3030, emissiveIntensity: 0}); g.add(cyl(1.2, 2, m, -8.9 + i * 2.54, 1.6, 6)); ms.push(m); const q = flatText('Q' + i, 1.3, '#cfd8dc'); q.position.set(-8.9 + i * 2.54, 1.7, 9.5); g.add(q); }
      [['v', -5.08], ['g', -2.54], ['ds', 0], ['shcp', 2.54], ['stcp', 5.08]].forEach(([k, x]) => { g.add(box(.6, 2, .6, metal, x, -1, 14)); A[k] = [x, 0, 14]; });
      upd = () => { const q = p.state.q || 0; ms.forEach((m, i) => { m.emissiveIntensity = (q >> i) & 1 ? 2.6 : 0; }); };
      break;
    }
    case 'ic': {
      const chip = CHIPS[p.p.chip] || CHIPS['74HC08'];
      const b = box(19.5, 4, 7, mat(0x1c1c1e, {roughness: .45}), 0, 2, 0); g.add(b); addHit(b, 'body');
      const top = flatText(p.p.chip + ' ' + chip[0], 2, '#e0e0e0'); top.position.set(0, 6.05, .3); g.add(top);
      g.add(Object.assign(cyl(.9, .2, mat(0x0a0a0a), -7.8, 6, -2), {}));
      const names = chip[0] === 'NOT' ? ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC'] : chip[0] === 'NOR' ? ['1Y', '1A', '1B', '2Y', '2A', '2B', 'GND', '3A', '3B', '3Y', '4A', '4B', '4Y', 'VCC'] : ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC'];
      // DIP-14: pins 1–7 along the front, 8–14 back from the right; the number and name of each pin is printed beside it
      const pinXZ = n => n <= 7 ? [-7.62 + (n - 1) * 2.54, 4.6] : [7.62 - (n - 8) * 2.54, -4.6];
      for (let n = 1; n <= 14; n++){ const [x, z] = pinXZ(n); g.add(box(.6, 3.2, 1.2, metal, x, 0, z * .82)); const t = flatText(n + ' ' + names[n - 1], 1.1, n === 7 || n === 14 ? '#ff8a80' : '#b3e5fc'); t.position.set(x, 4.05, z * .55); t.rotation.z = Math.PI / 2; g.add(t); }
      const at = name => { const n = names.indexOf(name) + 1; const [x, z] = pinXZ(n); return [x, 0, z * .82]; };
      if (chip[0] === 'NOT'){ A.a1 = at('1A'); A.y1 = at('1Y'); A.a2 = at('2A'); A.y2 = at('2Y'); }
      else { A.a1 = at('1A'); A.b1 = at('1B'); A.y1 = at('1Y'); A.a2 = at('2A'); A.b2 = at('2B'); A.y2 = at('2Y'); }
      A.g = at('GND'); A.v = at('VCC');
      break;
    }
    case 'resistor': case 'capacitor': case 'diode': case 'npn': {
      const lead = mat(0xb8bcc4, {metalness: .8, roughness: .35});
      if (p.t === 'resistor'){
        const bd = new T.Mesh(new T.CapsuleGeometry(1.4, 4.4, 6, 16), mat(0xd9c29a, {roughness: .5})); bd.rotation.z = Math.PI / 2; bd.position.y = 2.5; bd.castShadow = true; g.add(bd); addHit(bd, 'body');
        const [d1, d2, e] = bands(p.p.ohm);
        [d1, d2, Math.min(9, e)].forEach((c, i) => { const r = new T.Mesh(new T.CylinderGeometry(1.48, 1.48, .55, 16), mat(BANDS[c])); r.rotation.z = Math.PI / 2; r.position.set(-1.8 + i * 1.1, 2.5, 0); g.add(r); });
        const gd = new T.Mesh(new T.CylinderGeometry(1.48, 1.48, .55, 16), mat(0xc9a227, {metalness: .7})); gd.rotation.z = Math.PI / 2; gd.position.set(2, 2.5, 0); g.add(gd);
        g.add(box(10, .5, .5, lead, 0, 2.25, 0)); g.add(box(.5, 2.5, .5, lead, -5, 0, 0)); g.add(box(.5, 2.5, .5, lead, 5, 0, 0));
        A.pin = [-5, 0, 0]; A.k = [5, 0, 0];
      } else if (p.t === 'capacitor'){
        const bd = cyl(3.2, 9, mat(0x1f3fa8, {roughness: .4}), 0, 1.5, 0); g.add(bd); addHit(bd, 'body');
        g.add(cyl(3.25, .3, mat(0xc0c4cc, {metalness: .6}), 0, 10.4, 0));
        const st = box(1.4, 9, .2, mat(0xd0d0d0), 0, 1.5, 3.15); st.position.x = 2.3; g.add(st);
        g.add(box(.5, 2, .5, lead, -1.27, 0, 0)); g.add(box(.5, 2, .5, lead, 1.27, 0, 0));
        A.pin = [-1.27, 0, 0]; A.k = [1.27, 0, 0];
      } else if (p.t === 'diode'){
        const bd = new T.Mesh(new T.CylinderGeometry(1.3, 1.3, 5, 16), mat(0x151515, {roughness: .4})); bd.rotation.z = Math.PI / 2; bd.position.y = 2.2; g.add(bd); addHit(bd, 'body');
        const bandm = new T.Mesh(new T.CylinderGeometry(1.33, 1.33, .8, 16), mat(0xd0d0d0)); bandm.rotation.z = Math.PI / 2; bandm.position.set(1.8, 2.2, 0); g.add(bandm);
        g.add(box(9, .5, .5, lead, 0, 1.95, 0)); g.add(box(.5, 2.2, .5, lead, -4.5, 0, 0)); g.add(box(.5, 2.2, .5, lead, 4.5, 0, 0));
        A.pin = [-4.5, 0, 0]; A.k = [4.5, 0, 0];
      } else {
        const bd = new T.Mesh(new T.CylinderGeometry(2.4, 2.4, 5, 24, 1, false, 0, Math.PI), mat(0x151515)); bd.position.y = 6; bd.rotation.y = Math.PI / 2; g.add(bd); addHit(bd, 'body');
        g.add(box(4.8, 5, .1, mat(0x151515), 0, 3.5, 0));
        const t = flatText('NPN', 1.3, '#e0e0e0'); t.rotation.x = 0; t.position.set(0, 6, .1); g.add(t);
        [-1.27, 0, 1.27].forEach(x => g.add(box(.45, 4, .45, lead, x, 0, 0)));
        A.k = [-1.27, 0, 0]; A.pin = [0, 0, 0]; A.c = [1.27, 0, 0];
      }
      break;
    }
    case 'keypad': {
      const b = box(70, 1, 77, mat(0x22252b), 0, 0, 0); g.add(b);
      const keysM = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++){
        const ch = KEYS[r][c];
        const t = canvasTex(96, 96, (x) => { x.fillStyle = c === 3 ? '#c0392b' : r === 3 && c !== 1 ? '#2c6fd1' : '#e8e8e8'; x.fillRect(0, 0, 96, 96); x.fillStyle = (c === 3 || (r === 3 && c !== 1)) ? '#fff' : '#222'; x.font = 'bold 62px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 48, 52); });
        const side = mat(c === 3 ? 0xc0392b : r === 3 && c !== 1 ? 0x2c6fd1 : 0xe8e8e8);
        const k = new T.Mesh(new T.BoxGeometry(13, 2.4, 13), [side, side, new T.MeshStandardMaterial({map: t, roughness: .5}), side, side, side]);
        k.position.set(-25.5 + c * 17, 2.2, -28 + r * 15); k.castShadow = true; g.add(k); k.userData = {part: p, role: 'key', r, c}; hit.push(k); keysM.push(k);
      }
      ['r1', 'r2', 'r3', 'r4', 'c1', 'c2', 'c3', 'c4'].forEach((k, i) => { A[k] = [-8.9 + i * 2.54, 0, -38.5]; g.add(box(1.6, 1.2, 4, mat(0x222222), -8.9 + i * 2.54, 0, -37)); });
      upd = () => { keysM.forEach(k => { k.position.y = 2.2 - (p.state.key && p.state.key.r === k.userData.r && p.state.key.c === k.userData.c ? .9 : 0); }); };
      break;
    }
  }
  g.position.set(p.x, heightAt(p.x, p.z), p.z); g.rotation.y = (p.r || 0) * Math.PI / 2;
  const M = {g, upd, A, hit};
  if (p.id !== 'thumb') pinLabels(p, M);
  return M;
}
// which library object of the sketch a display part shows
function matchDev(r, p){
  if (!r) return null;
  if (p.t === 'lcd') return r.devices.find(d => d.type === 'lcd' && d.i2c === null && d.pins[0] === p.p.rs) || null;
  if (p.t === 'lcdi2c') return r.devices.find(d => d.type === 'lcd' && d.i2c !== null && (d.i2c === p.p.addr || r.devices.filter(x => x.type === 'lcd' && x.i2c !== null).length === 1)) || null;
  if (p.t === 'oled') return r.devices.find(d => d.type === 'oled') || null;
  if (p.t === 'keypad') return r.devices.find(d => d.type === 'keypad') || null;
  return null;
}
function drawLCD(cv, d, cols, rows, blink, powered){
  const c = cv.getContext('2d'), W = cv.width, H = cv.height;
  const lit = d ? d.light : (powered ? 1 : 1);
  c.fillStyle = lit ? '#7fbf2a' : '#2e4a12'; c.fillRect(0, 0, W, H);
  const cw = W / (cols + .6), chh = H / (rows + .4), ox = cw * .3, oy = chh * .2;
  const dw = cw * .82 / 5, dh = chh * .86 / 8;
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++){
    const code = d && d.on ? d.cell(r, col) : 32;
    let rowsBits;
    if (code < 16){ const g = d.cg[code & 7]; rowsBits = Array.from(g); }
    else { const gl = EC.inoRT.glyph(code); rowsBits = []; for (let y = 0; y < 8; y++){ let b = 0; for (let x = 0; x < 5; x++) if ((gl[x] >> y) & 1) b |= 1 << (4 - x); rowsBits.push(b); } }
    const cp = d && d.on && d.cursorPos && d.cursorPos();
    const here = cp && cp.r === r && cp.c === col;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++){
      let on = (rowsBits[y] >> (4 - x)) & 1;
      if (here && d.blink && blink) on = 1;
      if (here && d.cursor && y === 7) on = 1;
      c.fillStyle = on ? (lit ? '#1b2a0a' : '#0c1504') : (lit ? 'rgba(40,70,10,.16)' : 'rgba(0,0,0,.12)');
      c.fillRect(ox + col * cw + x * dw, oy + r * chh + y * dh, dw * .86, dh * .86);
    }
  }
}

/* ---------- wires ---------- */
function rebuildWires(){
  if (wires){ scene.remove(wires); wires.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  wires = new T.Group();
  const gndSlots = ['GND', 'GND2', 'GNDT']; let gi = 0;
  const wm = {};
  const WM = c => wm[c] || (wm[c] = mat(c, {roughness: .45}));
  for (const p of S.parts){
    const M = meshes.get(p.id); if (!M) continue;
    const T2 = TYPES[p.t];
    const list = T2.pins.map(([k]) => [k, p.p[k], SIGCOL[p.p[k] % 20]]).concat(T2.fixed.map(([k, w]) => [k, w === 'GND' ? gndSlots[(gi++) % 3] : w, w === 'GND' ? 0x2b2b2b : w === '5V' ? 0xe53935 : w === 'SDA' ? 0x29b6f6 : 0xffca28]));
    if (p.t === 'button' && p.p.wire === '5v') list[1] = ['o', '5V', 0xe53935];
    for (const [k, target, col] of list){
      if (!M.A[k] || HDR[target] === undefined) continue;
      const a = new T.Vector3(...M.A[k]).applyMatrix4(M.g.matrixWorld);
      const b = hdrPos(target);
      const lift = Math.max(a.y, b.y) + 9 + a.distanceTo(b) * .08;
      const dir = new T.Vector3().subVectors(b, a).setY(0).normalize();
      const pts = [a, a.clone().add(new T.Vector3(0, 6, 0)), a.clone().lerp(b, .3).setY(lift), a.clone().lerp(b, .7).setY(lift), b.clone().add(new T.Vector3(0, 7, 0)).addScaledVector(dir, -1), b];
      const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 48, .65, 8, false), WM(col)); tube.castShadow = true;
      wires.add(tube);
    }
  }
  scene.add(wires); dirty = true;
}

/* ---------- scene setup ---------- */
function init3d(){
  T = window.THREE3;
  try { renderer = new T.WebGLRenderer({antialias: true, alpha: false, preserveDrawingBuffer: true}); }
  catch (e){ $('#arload').textContent = 'This browser cannot show 3D (WebGL is off). The code and the Serial Monitor still work.'; return false; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  stage.appendChild(renderer.domElement); renderer.domElement.setAttribute('aria-label', 'Circuit bench in 3D');
  $('#arload').remove();
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(40, 1, 1, 4000);
  scene.add(new T.HemisphereLight(0xdfe8ff, 0x1a1f29, 1.25));
  const sun = new T.DirectionalLight(0xffffff, 2.1); sun.position.set(-120, 260, 140); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {left: -260, right: 260, top: 260, bottom: -260, near: 10, far: 900}); sun.shadow.bias = -0.0005; sun.shadow.radius = 4;
  scene.add(sun);
  const fill = new T.DirectionalLight(0x9fc2ff, .6); fill.position.set(200, 120, -160); scene.add(fill);
  scene.add(buildBench());
  board.g = buildBoard(); scene.add(board.g);
  board.g.traverse(o => { if (o.isMesh){ o.userData.board = 1; board.pick = board.pick || []; board.pick.push(o); } });
  raycaster = new T.Raycaster();
  applyTheme();
  rebuildAll();
  bindPointer();
  ready = true; resize();
  setTimeout(thumbs, 50);
  requestAnimationFrame(tick);
  return true;
}
function applyTheme(){
  if (!scene) return;
  const light = theme() === 'light';
  scene.background = new T.Color(light ? 0xe9eef5 : 0x0b0f16);
  board.table.material.color.set(light ? 0xc5cfdc : 0xffffff);
  dirty = true;
}
document.addEventListener('ec-theme', applyTheme);
function rebuildAll(){
  for (const [, M] of meshes){ scene.remove(M.g); }
  meshes.clear(); pick = [];
  for (const p of S.parts) addMesh(p);
  scene.updateMatrixWorld(true);
  rebuildWires();
}
function addMesh(p){
  const M = buildPart(p); meshes.set(p.id, M); scene.add(M.g); pick.push(...M.hit);
  M.g.traverse(o => { if (o.isMesh && !o.userData.part && o.geometry.type !== 'TorusGeometry') o.userData = {part: p, role: 'body'}; if (o.isMesh) pick.push(o); });
  M.upd(rt && !rt.error ? rt : null, performance.now());
}
function rebuildPart(p){
  const M = meshes.get(p.id); if (M){ scene.remove(M.g); }
  pick = pick.filter(o => o.userData.part !== p);
  addMesh(p); scene.updateMatrixWorld(true); rebuildWires(); if (selected === p) markSel();
}
let selMark = null;
function markSel(){
  if (selMark){ scene.remove(selMark); selMark.geometry.dispose(); selMark = null; }
  if (!selected || !meshes.get(selected.id)) return;
  const bx = new T.Box3().setFromObject(meshes.get(selected.id).g);
  const w = bx.max.x - bx.min.x + 6, d = bx.max.z - bx.min.z + 6;
  const ring = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({color: 0x46a8ff, transparent: true, opacity: .22, depthWrite: false}));
  ring.rotation.x = -Math.PI / 2; ring.position.set((bx.min.x + bx.max.x) / 2, heightAt(selected.x, selected.z) + .15, (bx.min.z + bx.max.z) / 2);
  selMark = ring; scene.add(ring); dirty = true;
}

/* ---------- camera ---------- */
function placeCam(){
  const top = S.view === 'top';
  const pitch = top ? 1.5 : cam.pitch;
  const y = Math.sin(pitch) * cam.dist, r = Math.cos(pitch) * cam.dist;
  camera.position.set(cam.tx + Math.sin(cam.yaw) * r, y, cam.tz + Math.cos(cam.yaw) * r);
  camera.lookAt(cam.tx, 0, cam.tz);
  dirty = true;
}
// frame the board and every part: the closest view that keeps all of them on the screen
function fitView(){
  if (!ready) return;
  const bx = new T.Box3().setFromObject(board.g);
  for (const [, M] of meshes) bx.expandByObject(M.g);
  cam.tx = (bx.min.x + bx.max.x) / 2; cam.tz = (bx.min.z + bx.max.z) / 2;
  const pts = [];
  for (const x of [bx.min.x, bx.max.x]) for (const y of [0, bx.max.y + 12]) for (const z of [bx.min.z, bx.max.z]) pts.push(new T.Vector3(x, y, z));
  const fits = () => { placeCam(); camera.updateMatrixWorld(); return pts.every(q => { const v = q.clone().project(camera); return Math.abs(v.x) < .9 && Math.abs(v.y) < .86 && v.z < 1; }); };
  let lo = 60, hi = 1200;
  for (let i = 0; i < 22; i++){ cam.dist = (lo + hi) / 2; if (fits()) hi = cam.dist; else lo = cam.dist; }
  cam.dist = hi; placeCam();
}
function resize(){
  if (!ready) return;
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (!resize.once){ resize.once = true; fitView(); }
  placeCam();
}
window.addEventListener('resize', resize);
const ndc = e => { const r = renderer.domElement.getBoundingClientRect(); return new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
function groundPoint(e, y){
  raycaster.setFromCamera(ndc(e), camera);
  const pl = new T.Plane(new T.Vector3(0, 1, 0), -(y || 0)), out = new T.Vector3();
  return raycaster.ray.intersectPlane(pl, out) ? out : null;
}
function bindPointer(){
  const el = renderer.domElement, ptrs = new Map();
  let mode = null, start = null, last = null, dragPart = null, dragOff = null, moved = false, pinch = 0;
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
    moved = false; start = last = {x: e.clientX, y: e.clientY};
    if (ptrs.size === 2){ const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); mode = 'pinch'; releaseAll(); return; }
    raycaster.setFromCamera(ndc(e), camera);
    const h = raycaster.intersectObjects(pick.concat(board.pick || []), false)[0];
    if (h && h.object.userData.part && e.button === 0){
      const p = h.object.userData.part, role = h.object.userData.role;
      if (role === 'press'){ p.state.down = 1; mode = 'press'; dragPart = p; inputChanged(); return; }
      if (role === 'key'){ p.state.key = {r: h.object.userData.r, c: h.object.userData.c}; const d = matchDev(rt, p); if (d) d.press(p.state.key.r, p.state.key.c); mode = 'press'; dragPart = p; inputChanged(); return; }
      if (role === 'knob'){ mode = 'knob'; dragPart = p; select(p); return; }
      if (role === 'stick'){ mode = 'stick'; dragPart = p; select(p); return; }
      if (role === 'slide'){ mode = 'slide'; dragPart = p; select(p); return; }
      mode = 'part'; dragPart = p; dragPart.role = role;
      const gp = groundPoint(e, heightAt(p.x, p.z)); dragOff = gp ? {x: p.x - gp.x, z: p.z - gp.z} : {x: 0, z: 0};
      return;
    }
    if (h && h.object.userData.board && e.button === 0 && !e.shiftKey){ mode = 'board'; return; }
    mode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
  });
  el.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
    const dx = e.clientX - last.x, dy = e.clientY - last.y; last = {x: e.clientX, y: e.clientY};
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) moved = true;
    if (mode === 'pinch' && ptrs.size === 2){ const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch){ cam.dist = Math.max(60, Math.min(900, cam.dist * pinch / d)); } pinch = d; placeCam(); return; }
    if (mode === 'board' && moved) mode = 'orbit';
    if (mode === 'orbit'){ cam.yaw -= dx * .006; cam.pitch = Math.max(.25, Math.min(1.5, cam.pitch + dy * .005)); placeCam(); }
    else if (mode === 'pan'){ const k = cam.dist / 600; cam.tx -= (Math.cos(cam.yaw) * dx - Math.sin(cam.yaw) * dy) * k; cam.tz -= (-Math.sin(cam.yaw) * dx - Math.cos(cam.yaw) * dy) * k; placeCam(); }
    else if ((mode === 'stick' || mode === 'slide') && dragPart){
      const q = dragPart.p;
      if (mode === 'stick'){ q.jx = Math.max(0, Math.min(1, q.jx + dx / 120)); q.jy = Math.max(0, Math.min(1, q.jy + dy / 120)); }
      else { const sx = Math.cos(cam.yaw) * dx - Math.sin(cam.yaw) * dy; q.value = Math.max(0, Math.min(1, q.value + sx / 200)); }
      meshes.get(dragPart.id).upd(rt, performance.now()); dirty = true; inputChanged(); save();
      if (selected === dragPart){ for (const k of ['jx', 'jy', 'value']){ const r2 = props.querySelector(`[data-pr="${k}"]`); if (r2){ r2.value = q[k]; const bb = props.querySelector(`[data-pv="${k}"]`); if (bb) bb.textContent = (+q[k]).toFixed(2); } } }
    }
    else if (mode === 'knob' && dragPart){ dragPart.p.value = Math.max(0, Math.min(1, dragPart.p.value - dy / 160 + dx / 400)); meshes.get(dragPart.id).upd(rt, performance.now()); dirty = true; inputChanged(); if (selected === dragPart) syncProps(); save(); }
    else if (mode === 'part' && dragPart && moved){
      const gp = groundPoint(e, heightAt(dragPart.x, dragPart.z)); if (!gp) return;
      dragPart.x = Math.round((gp.x + dragOff.x) * 2) / 2; dragPart.z = Math.round((gp.z + dragOff.z) * 2) / 2;
      const M = meshes.get(dragPart.id); M.g.position.set(dragPart.x, heightAt(dragPart.x, dragPart.z), dragPart.z); M.g.updateMatrixWorld(true);
      if (!bindPointer.wt){ bindPointer.wt = requestAnimationFrame(() => { bindPointer.wt = 0; rebuildWires(); if (selected) markSel(); }); }
      dirty = true;
    }
  });
  const up = e => {
    ptrs.delete(e.pointerId);
    if (mode === 'press'){ releaseAll(); }
    else if (mode === 'stick' && !moved && dragPart){ const p = dragPart; p.state.down = 1; inputChanged(); meshes.get(p.id).upd(rt, 0); setTimeout(() => { p.state.down = 0; inputChanged(); meshes.get(p.id) && meshes.get(p.id).upd(rt, 0); dirty = true; }, 250); }
    else if (mode === 'board' && !moved){ showCode(true); }
    else if (mode === 'part' && dragPart){
      if (!moved){
        if (dragPart.role === 'toggle'){ dragPart.p.on = dragPart.p.on ? 0 : 1; meshes.get(dragPart.id).upd(rt, 0); inputChanged(); save(); }
        if (dragPart.role === 'near'){ dragPart.p.near = dragPart.p.near ? 0 : 1; meshes.get(dragPart.id).upd(rt, 0); inputChanged(); save(); }
        if (dragPart.role === 'motion'){ const p = dragPart; p.state.motion = 1; inputChanged(); clearTimeout(p.state.mt); p.state.mt = setTimeout(() => { p.state.motion = 0; inputChanged(); dirty = true; }, 2500); }
        select(dragPart);
      } else { save(); rebuildWires(); markSel(); }
    } else if ((mode === 'orbit' || mode === 'pan') && !moved){ select(null); }
    if (!ptrs.size){ mode = null; dragPart = null; }
    dirty = true;
  };
  function releaseAll(){ for (const p of S.parts){ if (p.state.down){ p.state.down = 0; } if (p.state.key){ p.state.key = null; const d = matchDev(rt, p); if (d) d.release(); } } inputChanged(); dirty = true; }
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(60, Math.min(900, cam.dist * Math.exp(e.deltaY * .0012))); placeCam(); }, {passive: false});
}

/* ---------- properties panel ---------- */
function select(p){
  selected = p;
  if (ready) markSel();
  if (!p){ props.hidden = true; return; }
  const T2 = TYPES[p.t];
  const pinSel = (k, lab) => `<label class="sfield"><span>${esc(lab)}</span><select class="inp" data-pk="${k}">${PINS.map(n => `<option value="${n}"${p.p[k] === n ? ' selected' : ''}>${pinName(n)}${PWMS.has(n) ? ' ~' : ''}</option>`).join('')}</select></label>`;
  const rng = (k, lab, min, max, step, unit) => `<label class="sfield"><span>${esc(lab)} <b data-pv="${k}">${p.p[k]}${unit || ''}</b></span><input type="range" min="${min}" max="${max}" step="${step}" value="${p.p[k]}" data-pr="${k}" data-unit="${unit || ''}"></label>`;
  const opt = (k, lab, list) => `<label class="sfield"><span>${esc(lab)}</span><select class="inp" data-po="${k}">${list.map(([v, n]) => `<option value="${v}"${String(p.p[k]) === String(v) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  let h = `<div class="sph"><b>${esc(T2.name)}</b><button class="xbtn" data-pact="close" aria-label="Close">×</button></div>`;
  h += T2.pins.map(([k, lab]) => pinSel(k, lab)).join('');
  if (T2.fixed.length) h += `<p class="sfix">${T2.fixed.map(([k, w]) => `${k.toUpperCase()} → ${w === 'SDA' ? 'SDA (A4)' : w === 'SCL' ? 'SCL (A5)' : w}`).join(' · ')}</p>`;
  switch (p.t){
    case 'led': h += opt('color', 'Colour', Object.keys(LEDCOL).map(c => [c, c])); break;
    case 'button': h += opt('wire', 'Other leg to', [['gnd', 'GND (use INPUT_PULLUP)'], ['5v', '5V (with a pull-down)']]) + opt('color', 'Cap', [['red', 'red'], ['blue', 'blue'], ['green', 'green'], ['yellow', 'yellow'], ['black', 'black'], ['white', 'white']]); break;
    case 'switch': h += opt('on', 'Position', [[0, 'Off (LOW)'], [1, 'On (HIGH)']]); break;
    case 'pot': h += rng('value', 'Position', 0, 1, .01); break;
    case 'ldr': h += rng('lux', 'Light (lux)', 1, 2000, 1); break;
    case 'tmp36': h += rng('temp', 'Temperature °C', -40, 125, .5); break;
    case 'dht': h += rng('temp', 'Temperature °C', -40, 80, .1) + rng('hum', 'Humidity %', 0, 100, .5); break;
    case 'sonar': h += rng('cm', 'Distance cm', 2, 400, 1); break;
    case 'lcd': h += opt('rows', 'Size', [[2, '16 × 2'], [4, '20 × 4']]); break;
    case 'lcdi2c': h += opt('rows', 'Size', [[2, '16 × 2'], [4, '20 × 4']]) + opt('addr', 'I2C address', [[0x27, '0x27'], [0x3F, '0x3F']]); break;
    case 'neo': h += opt('shape', 'Shape', [['ring', 'Ring'], ['strip', 'Strip']]) + rng('n', 'LEDs', 1, 60, 1); break;
    case 'seg7': h += opt('common', 'Type', [['cathode', 'Common cathode (to GND)'], ['anode', 'Common anode (to 5V)']]); break;
    case 'servo': h += `<p class="sfix">Angle: <b data-sang>${p.state.angle == null ? '—' : p.state.angle + '°'}</b></p>`; break;
    case 'joystick': h += rng('jx', 'X', 0, 1, .01) + rng('jy', 'Y', 0, 1, .01) + '<p class="sfix">Drag the stick. Click it to press SW (use INPUT_PULLUP).</p>'; break;
    case 'slidepot': h += rng('value', 'Position', 0, 1, .01); break;
    case 'ir': h += opt('near', 'Obstacle', [[0, 'None (OUT = HIGH)'], [1, 'In front (OUT = LOW)']]); break;
    case 'mq2': h += rng('ppm', 'Gas ppm', 100, 10000, 10); break;
    case 'soil': h += rng('wet', 'Moisture %', 0, 100, 1); break;
    case 'motor': h += `<p class="sfix">Speed: PWM duty on the pin (analogWrite). A real motor needs a driver (L298N, transistor), never the pin alone.</p>`; break;
    case 'ledbar': h += opt('color', 'Colour', Object.keys(LEDCOL).map(c => [c, c])); break;
    case 'sr595': h += '<p class="sfix">shiftOut(DS, SH_CP, MSBFIRST, value) then a HIGH on ST_CP shows the bits on Q0–Q7.</p>'; break;
    case 'ic': h += opt('chip', 'Chip', Object.entries(CHIPS).map(([k, c]) => [k, `${k} (${c[0]})`])) + '<p class="sfix">Inputs come from Arduino output pins; read the output Y with digitalRead().</p>'; break;
    case 'resistor': { const [a, b2, e] = bands(p.p.ohm); h += rng('ohm', 'Ohms', 10, 100000, 10) + `<p class="sfix">Colour code: ${BANDN[a]}, ${BANDN[b2]}, ${BANDN[Math.min(9, e)]}, gold (±5 %). For an LED on 5 V: R = (5 − 2) / 0.02 = 150 Ω.</p><button class="btn sm" data-pact="tocalc" data-ex="(5 - 2) / 20 mA to ohm">Open in Calculator</button>`; break; }
    case 'capacitor': h += rng('uf', 'µF', 1, 2200, 1) + `<p class="sfix">With 10 kΩ: τ = RC = ${(10 * p.p.uf).toFixed(0)} ms.</p><button class="btn sm" data-pact="tocalc" data-ex="10 kohm * ${p.p.uf} uF to ms">Open in Calculator</button>`; break;
    case 'diode': case 'npn': h += '<p class="sfix">Shown for building the circuit; currents are worked out in the Circuits screen.</p><button class="btn sm" data-pact="toelec">Open Circuits</button>'; break;
  }
  const status = partStatus(p); if (status) h += `<p class="swarn">${esc(status)}</p>`;
  h += `<div class="row"><button class="btn sm" data-pact="rot">⟳ Rotate</button><button class="btn sm" data-pact="del">Delete</button></div>`;
  props.innerHTML = h; props.hidden = false;
}
function partStatus(p){
  if (!rt || rt.done) return '';
  if (/^(lcd|lcdi2c|oled|keypad)$/.test(p.t) && !matchDev(rt, p)){
    if (p.t === 'lcd') return `No LiquidCrystal in the code uses RS = ${pinName(p.p.rs)}.`;
    if (p.t === 'lcdi2c') return 'No LiquidCrystal_I2C object at this address in the code.';
    if (p.t === 'oled') return 'No Adafruit_SSD1306 object in the code.';
    return 'No Keypad object in the code.';
  }
  if (p.t === 'servo' && !rt.devices.some(d => d.type === 'servo' && d.pin === p.p.pin && d.on)) return `No servo.attach(${p.p.pin}) in the code yet.`;
  if (p.t === 'neo' && !rt.devices.some(d => d.type === 'neo' && d.pin === p.p.pin)) return `No Adafruit_NeoPixel on pin ${p.p.pin} in the code.`;
  return '';
}
function syncProps(){ if (!selected) return; const b = props.querySelector('[data-pv="value"]'); if (b) b.textContent = selected.p.value; const r = props.querySelector('[data-pr="value"]'); if (r) r.value = selected.p.value; }
props.addEventListener('change', e => {
  const p = selected; if (!p) return;
  const t = e.target;
  if (t.dataset.pk){ p.p[t.dataset.pk] = +t.value; rebuildPart(p); inputChanged(); save(); }
  if (t.dataset.po){ const k = t.dataset.po; p.p[k] = /^(rows|on|addr|near)$/.test(k) ? +t.value : t.value; if (k === 'rows') p.p.cols = p.p.rows === 4 ? 20 : 16; rebuildPart(p); inputChanged(); save(); select(p); }
});
props.addEventListener('input', e => {
  const p = selected, t = e.target; if (!p || !t.dataset.pr) return;
  p.p[t.dataset.pr] = +t.value; const b = props.querySelector(`[data-pv="${t.dataset.pr}"]`); if (b) b.textContent = t.value + t.dataset.unit;
  if (p.t === 'neo' || p.t === 'resistor'){ clearTimeout(props.nt); props.nt = setTimeout(() => { rebuildPart(p); if (p.t === 'resistor') select(p); }, 150); } else { const M = meshes.get(p.id); if (M) M.upd(rt, performance.now()); }
  inputChanged(); dirty = true; save();
});
props.addEventListener('click', e => {
  const b = e.target.closest('[data-pact]'); if (!b || !selected) return;
  const p = selected;
  if (b.dataset.pact === 'close') select(null);
  if (b.dataset.pact === 'tocalc'){ EC.go('calc'); const i = document.getElementById('cinp'); if (i){ i.value = b.dataset.ex; i.dispatchEvent(new Event('input', {bubbles: true})); i.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true})); } return; }
  if (b.dataset.pact === 'toelec'){ EC.go('elec'); return; }
  if (b.dataset.pact === 'rot'){ p.r = ((p.r || 0) + 1) % 4; rebuildPart(p); save(); }
  if (b.dataset.pact === 'del'){ S.parts = S.parts.filter(x => x !== p); const M = meshes.get(p.id); if (M) scene.remove(M.g); meshes.delete(p.id); pick = pick.filter(o => o.userData.part !== p); select(null); rebuildWires(); save(); }
});
function addPart(t, pp, at){
  const p = norm({t, x: 0, z: 0, p: pp || {}});
  // a free spot on the breadboard, then around the board
  const spots = [];
  for (let k = 0; k < 40; k++) spots.push([BB.x - 25 + (k % 4) * 17, BB.z - 15 + Math.floor(k / 4) * 15]);
  const far = (x, z) => S.parts.every(q => Math.hypot(q.x - x, q.z - z) > Math.max(TYPES[q.t].w, TYPES[t].w) * .6 + 4);
  let pos = at || spots.find(([x, z]) => far(x, z));
  if (!pos){ for (let k = 0; k < 60 && !pos; k++){ const a = k * 0.9, r = 90 + k * 5; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (far(x, z)) pos = [x, z]; } }
  if (TYPES[t].w > 40 && !at){ const big = [[0, -78], [0, 80], [-110, 0], [190, 0]].find(([x, z]) => far(x, z)); if (big) pos = big; }
  [p.x, p.z] = pos || [0, 90];
  S.parts.push(p); if (ready){ addMesh(p); scene.updateMatrixWorld(true); rebuildWires(); }
  save(); return p;
}
const pal = $('#arpal');
pal.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && pal.scrollWidth > pal.clientWidth){ pal.scrollLeft += e.deltaY; e.preventDefault(); } }, {passive: false});
pal.addEventListener('click', e => { const b = e.target.closest('.pal'); if (!b || !EC.fx.clickOk(pal)) return; const p = addPart(b.dataset.t); select(p); showTab('bench'); EC.fx.chime && EC.fx.chime(1.2); });
let ghost = null;
const dropGhost = () => { if (ghost){ scene.remove(ghost.g); ghost = null; dirty = true; } };
EC.fx.palette(pal, {target: stage,
  move(t, e, inside){
    if (!ready) return;
    if (!inside){ dropGhost(); return; }
    if (!ghost || ghost.t !== t){ dropGhost(); const tp = {t, id: 'thumb', x: 0, z: 0, r: 0, p: Object.assign({}, TYPES[t].props, ...TYPES[t].pins.map(([k, , d]) => ({[k]: d}))), state: {}}; ghost = buildPart(tp); ghost.t = t; ghost.g.traverse(o => { if (o.material && !o.material.length){ o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = Math.min(o.material.opacity, .6); } }); scene.add(ghost.g); }
    const gp = groundPoint(e, 0); if (gp){ ghost.g.position.set(gp.x, heightAt(gp.x, gp.z), gp.z); dirty = true; }
  },
  drop(t, e){ dropGhost(); if (!ready) return; const gp = groundPoint(e, 0); const p = addPart(t, null, gp ? [Math.round(gp.x * 2) / 2, Math.round(gp.z * 2) / 2] : null); select(p); EC.fx.chime && EC.fx.chime(1.2); },
  cancel(){ dropGhost(); }});
// a picture of every part, drawn once with the same 3D models
function thumbs(){
  let r2;
  try { r2 = new T.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true}); } catch (e){ return; }
  r2.setPixelRatio(1); r2.setSize(96, 72, false); r2.outputColorSpace = T.SRGBColorSpace; r2.toneMapping = T.ACESFilmicToneMapping;
  const sc = new T.Scene(); sc.add(new T.HemisphereLight(0xffffff, 0x334455, 1.7)); const dl = new T.DirectionalLight(0xffffff, 2); dl.position.set(-60, 120, 90); sc.add(dl);
  const cm = new T.PerspectiveCamera(30, 4 / 3, 1, 3000);
  for (const t of Object.keys(TYPES)){
    const tp = {t, id: 'thumb', x: 0, z: 0, r: 0, p: Object.assign({}, TYPES[t].props, ...TYPES[t].pins.map(([k, , d]) => ({[k]: d}))), state: {}};
    if (t === 'neo') tp.p.n = 12;
    const M = buildPart(tp); M.upd(null, 0); sc.add(M.g); M.g.updateMatrixWorld(true);
    const bx = new T.Box3(); M.g.traverse(o => { if (o.isMesh && !o.userData.label) bx.expandByObject(o); }); const c = new T.Vector3(), sz = new T.Vector3(); bx.getCenter(c); bx.getSize(sz);
    const d = Math.max(sz.x, sz.z * 1.2, sz.y * 1.4) * 1.75 + 6;
    cm.position.set(c.x - d * .45, c.y + d * .85, c.z + d * .75); cm.lookAt(c);
    r2.render(sc, cm);
    const el = pal.querySelector(`[data-th="${t}"]`); if (el) el.style.backgroundImage = `url(${r2.domElement.toDataURL()})`;
    sc.remove(M.g); M.g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  r2.dispose(); if (r2.forceContextLoss) r2.forceContextLoss();
}

/* ============================== running ============================== */
let rt = null, raf = 0, lastT = 0, simStart = 0, realStart = 0, audio = null, osc = null, gain = null, soundOn = false;
function hooks(){
  const find = (pin, f) => S.parts.find(p => f(p, pin));
  return {
    serial: s => { serialOut(s); plotFeed(s); board.txUntil = performance.now() + 60; },
    inputDigital(pin){
      for (const p of S.parts){
        if (p.t === 'button' && p.p.pin === pin){ if (p.p.wire === '5v') return p.state.down ? 1 : 0; return p.state.down ? 0 : null; }
        if (p.t === 'switch' && p.p.pin === pin) return p.p.on ? 1 : 0;
        if (p.t === 'pir' && p.p.pin === pin) return p.state.motion ? 1 : 0;
        if (p.t === 'pot' && p.p.pin === pin) return p.p.value > .5 ? 1 : 0;
        if (p.t === 'keypad'){ const ks = ['r1', 'r2', 'r3', 'r4', 'c1', 'c2', 'c3', 'c4']; if (ks.some(k => p.p[k] === pin)) return null; }
        if (p.t === 'joystick' && p.p.sw === pin) return p.state.down ? 0 : null;
        if (p.t === 'ir' && p.p.pin === pin) return p.p.near ? 0 : 1;
        if (p.t === 'slidepot' && p.p.pin === pin) return p.p.value > .5 ? 1 : 0;
        if (p.t === 'mq2' && p.p.pin === pin) return p.p.ppm > 1000 ? 1 : 0;
        if (p.t === 'ic'){ const g = icOut(p, pin); if (g !== null) return g; }
      }
      return null;
    },
    inputAnalog(pin){
      for (const p of S.parts){
        if (p.t === 'pot' && p.p.pin === pin) return p.p.value * 5;
        if (p.t === 'ldr' && p.p.pin === pin){ const r = 10000 * Math.pow(p.p.lux / 10, -0.7) * 5; return 5 * 10000 / (10000 + r); }
        if (p.t === 'tmp36' && p.p.pin === pin) return 0.5 + p.p.temp * 0.01;
        if (p.t === 'button' && p.p.pin === pin){ if (p.p.wire === '5v') return p.state.down ? 5 : 0; return p.state.down ? 0 : null; }
        if (p.t === 'switch' && p.p.pin === pin) return p.p.on ? 5 : 0;
        if (p.t === 'pir' && p.p.pin === pin) return p.state.motion ? 5 : 0;
        if (p.t === 'joystick'){ if (p.p.x === pin) return p.p.jx * 5; if (p.p.y === pin) return p.p.jy * 5; }
        if (p.t === 'slidepot' && p.p.pin === pin) return p.p.value * 5;
        if (p.t === 'mq2' && p.p.pin === pin) return Math.min(5, 0.1 + Math.log10(Math.max(1, p.p.ppm)) * 1.2);
        if (p.t === 'soil' && p.p.pin === pin) return 5 * (1 - p.p.wet / 100 * .7);
        if (p.t === 'ir' && p.p.pin === pin) return p.p.near ? 0 : 5;
        if (p.t === 'ic'){ const g = icOut(p, pin); if (g !== null) return g * 5; }
      }
      return null;
    },
    onWrite(pin, val){
      for (const p of S.parts) if (p.t === 'sr595' && p.p.stcp === pin && val){ p.state.q = p.state.reg || 0; dirty = true; }
    },
    shift(dp, cp, order, val){
      for (const p of S.parts) if (p.t === 'sr595' && p.p.ds === dp && p.p.shcp === cp){ let q = val; if (!order){ q = 0; for (let i = 0; i < 8; i++) if ((val >> i) & 1) q |= 1 << (7 - i); } p.state.reg = q; }
    },
    pulseIn(pin, level){ const p = find(pin, (q, n) => q.t === 'sonar' && q.p.echo === n); return p && level ? Math.round(p.p.cm * 58.3) : 0; },
    dht(pin){ const p = find(pin, (q, n) => q.t === 'dht' && q.p.pin === n); return p ? {t: p.p.temp, h: p.p.hum} : null; },
    tone(pin, f){ board.tones = board.tones || {}; board.tones[pin] = f; updateSound(); },
    warn: m => showWarn(m),
    error: m => { serialOut('\n[' + m + ']\n'); setRun(false, m); }
  };
}
function inputChanged(){ if (rt && !rt.done) rt.inputChanged(); }
// a 74HC gate drives its output pin from the levels the Arduino puts on its inputs
function icOut(p, pin){
  const chip = CHIPS[p.p.chip] || CHIPS['74HC08'];
  for (const n of [1, 2]){
    if (p.p['y' + n] !== pin || pin < 0) continue;
    const lv = k => { const q = p.p[k + n]; if (q < 0 || !rt) return 0; const o = rt.pinOut(q); return o === null ? 0 : (o >= .5 ? 1 : 0); };
    return chip[1](lv('a'), lv('b'));
  }
  return null;
}
const warns = [];
function showWarn(m){ warns.push(m); hint.innerHTML = warns.slice(-2).map(w => `<div>⚠ ${esc(w)}</div>`).join(''); hint.classList.add('on'); }
function setRun(on, msg){
  $('#arrun').querySelector('span').textContent = on ? 'Restart' : 'Run';
  $('#arstop').disabled = !on;
  stat.classList.toggle('busy', on);
  if (!on){ stat.textContent = msg ? 'Stopped: error' : 'Stopped'; if (rt) rt.stop(); updateSound(true); }
}
function run(){
  return loadScripts().then(() => {
    if (!ready && !initTried){ initTried = true; init3d(); }
    if (rt){ rt.stop(); rt = null; }
    const r = EC.inoCC.tryCompile(src.value);
    if (!r.ok){ showError(r.error, r.line); stat.textContent = 'Compile error'; stat.classList.add('flash'); setTimeout(() => stat.classList.remove('flash'), 1100); setRun(false); stat.textContent = 'Compile error'; return false; }
    errLine = 0; errBox.hidden = true; paint();
    warns.length = 0; hint.innerHTML = ''; hint.classList.remove('on');
    r.warnings.forEach(w => showWarn(`line ${w.line}: ${w.msg}`));
    const pct = Math.round(r.ram / 2048 * 100);
    $('#arram').textContent = `Global variables use about ${r.ram} bytes (${pct}%) of 2048 bytes of RAM.`;
    outBuf = ''; outDirty = true; series.length = 0; lineBuf = '';
    for (const q of S.parts){ q.state.q = 0; q.state.reg = 0; }
    rt = EC.inoRT.create(r, hooks());
    if (rt.error){ setRun(false, rt.error); return false; }
    board.tones = {};
    simStart = 0; realStart = performance.now(); lastT = realStart;
    setRun(true);
    stat.textContent = 'Running';
    autoParts(r);
    if (selected) select(selected);
    if (!raf) raf = requestAnimationFrame(tick);
    if (narrow() && grid.dataset.tab === 'code') showTab(S.parts.length ? 'bench' : 'ser');
    return true;
  }).catch(e => { stat.textContent = 'Could not load the simulator'; showError(String(e.message || e), 0); });
}
let initTried = false;
// parts the code uses but the bench lacks are added once, wired as in the code
function autoParts(){
  if (!rt) return;
  const added = [];
  for (const d of rt.devices){
    if (d.type === 'lcd' && d.i2c === null && !S.parts.some(p => p.t === 'lcd' && p.p.rs === d.pins[0])){ const pp = d.pins.length >= 6 ? {rs: d.pins[0], en: d.pins[1], d4: d.pins[d.pins.length - 4], d5: d.pins[d.pins.length - 3], d6: d.pins[d.pins.length - 2], d7: d.pins[d.pins.length - 1]} : {}; added.push(addPart('lcd', pp)); }
    if (d.type === 'lcd' && d.i2c !== null && !S.parts.some(p => p.t === 'lcdi2c')) added.push(addPart('lcdi2c', {addr: d.i2c, cols: d.cols, rows: d.rows}));
    if (d.type === 'oled' && !S.parts.some(p => p.t === 'oled')) added.push(addPart('oled'));
    if (d.type === 'neo' && !S.parts.some(p => p.t === 'neo' && p.p.pin === d.pin)) added.push(addPart('neo', {pin: d.pin, n: d.n, shape: d.n > 24 ? 'strip' : 'ring'}));
    if (d.type === 'dht' && !S.parts.some(p => p.t === 'dht' && p.p.pin === d.pin)) added.push(addPart('dht', {pin: d.pin}));
    if (d.type === 'keypad' && !S.parts.some(p => p.t === 'keypad') && d.rowPins.length === 4 && d.colPins.length === 4) added.push(addPart('keypad', {r1: d.rowPins[0], r2: d.rowPins[1], r3: d.rowPins[2], r4: d.rowPins[3], c1: d.colPins[0], c2: d.colPins[1], c3: d.colPins[2], c4: d.colPins[3]}));
  }
  // a servo is attached in setup(): check after it ran
  setTimeout(() => {
    if (!rt) return;
    for (const d of rt.devices) if (d.type === 'servo' && d.on && !S.parts.some(p => p.t === 'servo' && p.p.pin === d.pin)) { addPart('servo', {pin: d.pin}); EC.toast && EC.toast('Added a servo on pin ' + d.pin); }
  }, 400);
  if (added.length) EC.toast && EC.toast('Added to the bench: ' + added.map(p => TYPES[p.t].name).join(', '));
}
function stop(){ if (rt){ rt.stop(); } setRun(false); dirty = true; }
$('#arrun').onclick = () => run();
$('#arstop').onclick = stop;
function updateSound(off){
  const f = !off && rt && !rt.done && soundOn ? Math.max(0, ...Object.values(board.tones || {}), ...S.parts.filter(p => p.t === 'buzzer' && rt.pinOut(p.p.pin) === 1).map(() => 2300)) : 0;
  if (!f){ if (gain) gain.gain.setTargetAtTime(0, audio.currentTime, .01); return; }
  if (!audio){ try { audio = new (window.AudioContext || window.webkitAudioContext)(); osc = audio.createOscillator(); gain = audio.createGain(); osc.type = 'square'; gain.gain.value = 0; osc.connect(gain); gain.connect(audio.destination); osc.start(); } catch (e){ return; } }
  osc.frequency.setTargetAtTime(f, audio.currentTime, .002); gain.gain.setTargetAtTime(.05, audio.currentTime, .005);
}
$('#arsnd').onclick = () => { soundOn = !soundOn; $('#arsnd').textContent = soundOn ? '🔊' : '🔇'; $('#arsnd').setAttribute('aria-pressed', String(soundOn)); if (audio && audio.state === 'suspended') audio.resume(); updateSound(); };

let lastStat = 0;
function tick(t){
  raf = 0;
  const active = v.classList.contains('act');
  if (rt && !rt.done && active){
    const dt = Math.min(100, t - lastT);
    rt.runFor(dt * 1000, 14);
    if (rt.error) setRun(false, rt.error);
    if (t - lastStat > 250){
      lastStat = t;
      const sec = rt.t / 1e6;
      stat.textContent = `Running · ${sec < 60 ? sec.toFixed(1) + ' s' : Math.floor(sec / 60) + ' min ' + Math.floor(sec % 60) + ' s'}`;
      const sa = props.querySelector('[data-sang]'); if (sa && selected) sa.textContent = selected.state.angle == null ? '—' : selected.state.angle + '°';
      $('#arbaud').textContent = rt.$.Serial.baud ? rt.$.Serial.baud + ' baud' : '';
      if (board.tones){ let ch = false; for (const k in board.tones) if (board.tones[k] && !rt.pins[k].tone){ board.tones[k] = 0; ch = true; } if (ch) updateSound(); }
      if (S.parts.some(p => p.t === 'buzzer')) updateSound();
    }
    dirty = true;
  } else if (rt && rt.done && !rt.error && $('#arstop').disabled === false) setRun(false);
  lastT = t;
  flushOut();
  if (plotOn && rt && !rt.done && Math.floor(t / 100) !== tick.pl){ tick.pl = Math.floor(t / 100); drawPlot(); }
  if (ready && (dirty || (rt && !rt.done)) && active){
    const live = rt && !rt.error ? rt : null;
    for (const p of S.parts){ const M = meshes.get(p.id); if (M) M.upd(live && !live.done ? live : (live && /^(lcd|lcdi2c|oled)$/.test(p.t) ? live : null), t); }
    const L = live && !live.done ? live.pinOut(13) || 0 : 0;
    board.L.m.emissiveIntensity = L * 3; board.L.s.material.opacity = L * .9;
    const tx = board.txUntil > t ? 1 : 0; board.TX.m.emissiveIntensity = tx * 3; board.TX.s.material.opacity = tx * .8;
    renderer.render(scene, camera); dirty = false;
    placeCall();
  }
  if (active || (rt && !rt.done)) raf = requestAnimationFrame(tick);
}

const call = $('#arcall');
function placeCall(){
  if (!ready) return;
  const open = grid.classList.contains('code');
  const w = new T.Vector3(9, 6, 8); w.project(camera);
  const r = stage.getBoundingClientRect(), x = (w.x + 1) / 2 * r.width, y = (1 - w.y) / 2 * r.height;
  const vis = !open && w.z < 1 && x > 0 && x < r.width && y > 0 && y < r.height;
  call.hidden = !vis;
  if (vis){
    // the badge goes to the side of the chip where no part is, so it never covers a button or a knob
    const pv = new T.Vector3(), pts = [];
    for (const M of meshes.values()){ M.g.getWorldPosition(pv); pv.project(camera); pts.push([(pv.x + 1) / 2 * r.width, (1 - pv.y) / 2 * r.height]); }
    const cover = sgn => pts.filter(([px, py]) => py > y - 120 && py < y + 5 && (sgn > 0 ? px > x + 25 && px < x + 200 : px < x - 25 && px > x - 200)).length;
    const flip = cover(-1) < cover(1) || x + 200 > r.width;
    call.classList.toggle('flip', flip && x - 200 > 0 || (flip && x + 200 > r.width));
    call.style.left = Math.round(x) + 'px'; call.style.top = Math.round(y) + 'px';
  }
}
call.addEventListener('click', () => showCode(true));
$('#arcode').onclick = () => showCode(!grid.classList.contains('code'));
$('#arcclose').onclick = () => showCode(false);

/* ---------- serial plotter and the Lab ---------- */
const plot = $('#arplot'), series = []; let plotOn = false, lineBuf = '';
function plotFeed(s){
  lineBuf += s;
  let i;
  while ((i = lineBuf.indexOf('\n')) >= 0){
    const line = lineBuf.slice(0, i); lineBuf = lineBuf.slice(i + 1);
    const nums = (line.match(/-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g) || []).map(Number).slice(0, 6);
    if (!nums.length) continue;
    nums.forEach((n, k) => { (series[k] = series[k] || []).push(n); if (series[k].length > 4000) series[k].shift(); });
  }
  if (lineBuf.length > 400) lineBuf = '';
}
const PCOL = ['#4fc3f7', '#ff8a65', '#a5d65a', '#f06292', '#ffd54f', '#9575cd'];
function drawPlot(){
  if (!plotOn) return;
  const W = plot.clientWidth, H = plot.clientHeight; if (!W || !H) return;
  const dpr = Math.min(2, devicePixelRatio || 1); if (plot.width !== W * dpr){ plot.width = W * dpr; plot.height = H * dpr; }
  const g = plot.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const N = Math.max(2, Math.min(300, Math.max(0, ...series.map(a => a.length)))), data = series.map(a => a.slice(-N));
  let lo = Infinity, hi = -Infinity; data.forEach(a => a.forEach(v2 => { lo = Math.min(lo, v2); hi = Math.max(hi, v2); }));
  g.font = '11px ' + getComputedStyle(document.body).getPropertyValue('--mono'); g.fillStyle = getComputedStyle(v).color;
  if (!isFinite(lo)){ g.fillText('Print numbers with Serial.println() to plot them (several on a line: one curve each).', 10, 20); return; }
  if (hi === lo){ hi += 1; lo -= 1; }
  const pad = (hi - lo) * .08; lo -= pad; hi += pad;
  const X = i => 44 + i / (N - 1) * (W - 54), Y = v2 => 8 + (hi - v2) / (hi - lo) * (H - 22);
  g.strokeStyle = 'rgba(128,140,160,.25)'; g.lineWidth = 1;
  for (let k = 0; k <= 4; k++){ const v2 = lo + (hi - lo) * k / 4, y = Y(v2); g.beginPath(); g.moveTo(44, y); g.lineTo(W - 10, y); g.stroke(); g.fillText(+v2.toPrecision(4) + '', 2, y + 4); }
  data.forEach((a, k) => { g.strokeStyle = PCOL[k % 6]; g.lineWidth = 1.6; g.beginPath(); a.forEach((v2, i) => { const x = X(i + N - a.length), y = Y(v2); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); });
}
v.querySelector('.sertabs').addEventListener('click', e => {
  const b = e.target.closest('[data-ser]'); if (!b) return;
  plotOn = b.dataset.ser === 'plot';
  v.querySelectorAll('[data-ser]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  sout.hidden = plotOn; plot.hidden = !plotOn; drawPlot();
});
$('#arlab').onclick = () => {
  const cols = series.filter(a => a.length);
  if (!cols.length){ EC.toast && EC.toast('No numbers in the Serial Monitor yet'); return; }
  const n = Math.min(...cols.map(a => a.length), 2000);
  const rows = []; for (let i = 0; i < n; i++) rows.push(cols.map(a => a[a.length - n + i]).join(' '));
  const code = `serial = [${rows.join('; ')}];\nplot(serial); grid on; title('Serial data from the Arduino'); size(serial)`;
  EC.go('lab'); setTimeout(() => EC.lab && EC.lab.run(code), 300);
};

/* ---------- toolbar ---------- */
$('#arex').addEventListener('change', e => {
  const k = e.target.value; e.target.value = ''; if (!k) return;
  if (S.code.trim() && S.code !== Object.values(EX).find(x => x.code === S.code)?.code && !confirm('Replace your code and parts with this example?')) return;
  stop();
  const ex = EX[k];
  S.code = ex.code; src.value = S.code; errLine = 0; errBox.hidden = true; paint();
  S.parts = ex.parts.map(p => norm(JSON.parse(JSON.stringify(p))));
  select(null);
  if (ready){ rebuildAll(); fitView(); }
  save();
  run();
});
$('#arview').onclick = () => { S.view = S.view === 'top' ? '3d' : 'top'; $('#arview').textContent = S.view === 'top' ? 'Top' : '3D'; if (ready) placeCam(); save(); };
$('#arview').textContent = S.view === 'top' ? 'Top' : '3D';
$('#ardl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([src.value], {type: 'text/plain'})); a.download = 'sketch.ino'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$('#arup').onclick = () => $('#arfile').click();
$('#arfile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { S.code = t; src.value = t; paint(); save(); EC.toast && EC.toast('Opened ' + f.name); }); e.target.value = ''; });
$('#arhelp').onclick = () => {
  props.hidden = false; selected = null;
  props.innerHTML = `<div class="sph"><b>About the simulator</b><button class="xbtn" data-pact="close" aria-label="Close">×</button></div>
  <p>Write Arduino code, press <b>Run</b>: the built-in compiler turns the sketch into a program that runs here, on a simulated Arduino Uno (16-bit int, 32-bit long, the same overflow and integer division).</p>
  <p><b>Language:</b> variables, arrays (also 2D), functions, struct, enum, #define, String, char arrays, sprintf, all operators and statements.</p>
  <p><b>Libraries:</b> Serial, LiquidCrystal, LiquidCrystal_I2C, Adafruit_SSD1306 (OLED), Servo, Adafruit_NeoPixel, DHT, Keypad, Wire, EEPROM, interrupts on pins 2 and 3.</p>
  <p><b>Not yet:</b> your own classes, pointer arithmetic, templates. A real board compiles with avr-gcc: download the .ino and upload it with the Arduino IDE.</p>
  <p><b>Code:</b> click the Arduino (or the <b>&lt;/&gt; Code</b> arrow) to write its code.</p>
  <p><b>Parts:</b> press a part in the bar and drag it onto the bench, or tap it to add it. Each pin shows its name and the Arduino pin it goes to.</p>
  <p><b>Bench:</b> drag on empty space to turn the view, Shift-drag or two fingers to move, wheel or pinch to zoom. Drag a part to move it, click it to set its pins. Click buttons, keys, the switch and the PIR sensor; drag the knob up or down.</p>`;
};
document.addEventListener('keydown', e => { if (!v.classList.contains('act')) return; if (e.key === 'F5' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target !== src)){ e.preventDefault(); run(); } });

showTab('bench');
paint();
EC.sim = {
  show(){
    loadScripts().then(() => { if (!ready && !initTried){ initTried = true; init3d(); } else resize(); if (!raf) raf = requestAnimationFrame(tick); dirty = true; })
      .catch(() => { const l = $('#arload'); if (l) l.textContent = 'Could not load the 3D bench (check the connection).'; });
  },
  run, stop, get rt(){ return rt; }, get project(){ return S; }, examples: EX, types: TYPES, addPart, select, showCode,
  // replace the sketch and the bench, then run (used by the Logic screen)
  load(code, parts){
    stop(); S.code = code; src.value = code; errLine = 0; errBox.hidden = true; paint();
    S.parts = parts.map(q => norm(JSON.parse(JSON.stringify(q)))); select(null);
    const go = () => { rebuildAll(); fitView(); save(); run(); };
    if (ready) go(); else { save(); loadScripts().then(() => { if (!ready && !initTried){ initTried = true; init3d(); } fitView(); run(); }); }
  },
  // where a part is on the screen (for tests and help)
  screenOf(id, role){
    const M = meshes.get(id); if (!M || !ready) return null;
    const o = role ? M.hit.find(m => m.userData.role === role) || M.g : M.g;
    const w = new T.Vector3(); o.getWorldPosition(w); w.project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    return {x: r.left + (w.x + 1) / 2 * r.width, y: r.top + (1 - w.y) / 2 * r.height};
  },
  get ready(){ return ready; }
};
})();
