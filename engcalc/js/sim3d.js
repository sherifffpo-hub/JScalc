/* Arduino simulator screen: a code editor, a 3D bench with an Arduino Uno and parts, and the Serial Monitor.
   The sketch is compiled by ino-cc.js and run by ino-rt.js; the parts read the pins and show what the code
   writes (LED light, LCD and OLED text, servo angle, NeoPixel colours…). three.js is loaded when the screen opens. */
(function(){
'use strict';
const {$, esc} = EC;
const v = $('#v-sim'); if (!v) return;
const VER = ((document.currentScript && document.currentScript.src || '').match(/\?v=[^&#]+/) || [''])[0];
const PINS = [-1].concat(Array.from({length: 20}, (_, i) => i));
const pinName = p => p < 0 ? '—' : p >= 100 ? 'wired' : p >= 14 ? 'A' + (p - 14) : 'D' + p;
const SIGCOL = [0xf4a63a, 0x4fc3f7, 0xa5d65a, 0xf06292, 0xffd54f, 0x9575cd, 0x4db6ac, 0xff8a65, 0x81c784, 0xba68c8, 0x64b5f6, 0xffb74d, 0xe57373, 0x4dd0e1, 0xaed581, 0xf48fb1, 0x7986cb, 0xdce775, 0x90a4ae, 0xff7043];

/* ============================== part types ============================== */
// pins: [key, label, default]; fixed wires: [anchor, GND|5V|SDA|SCL]
const TYPES = {
  led: {name: 'LED', pins: [['pin', 'Anode (+), through 220 Ω', 13]], fixed: [['k', 'GND']], props: {color: 'red'}, w: 6},
  rgb: {name: 'RGB LED', pins: [['r', 'Red', 9], ['g', 'Green', 10], ['b', 'Blue', 11]], fixed: [['k', 'GND']], props: {}, w: 8},
  button: {name: 'Push button', pins: [['pin', 'Signal', 2]], fixed: [['o', 'GND']], props: {wire: 'gnd', color: 'red'}, w: 12},
  switch: {name: 'Slide switch', pins: [['pin', 'Signal (middle leg)', 7]], fixed: [['o', '5V'], ['g', 'GND']], props: {on: 0}, w: 12},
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
  ic: {name: 'Logic gate IC (74HC)', pins: [1, 2, 3, 4, 5, 6].flatMap(n => [['a' + n, `Gate ${n} input A`, n === 1 ? 2 : -1], ['b' + n, `Gate ${n} input B`, n === 1 ? 3 : -1], ['y' + n, `Gate ${n} output Y`, n === 1 ? 4 : -1]]), fixed: [['g', 'GND'], ['v', '5V']], props: {chip: '74HC08'}, w: 22},
  resistor: {name: 'Resistor', pins: [['pin', 'Leg 1', 13]], fixed: [['k', 'GND']], props: {ohm: 220}, w: 12},
  capacitor: {name: 'Capacitor', pins: [['pin', '+ leg', 14]], fixed: [['k', 'GND']], props: {uf: 100}, w: 10},
  diode: {name: 'Diode 1N4007', pins: [['pin', 'Anode', 7]], fixed: [['k', 'GND']], props: {}, w: 10},
  npn: {name: 'NPN transistor', pins: [['pin', 'Base (via 1 kΩ)', 9]], fixed: [['k', 'GND']], props: {}, w: 8}
};
// 74HC chips: the gate each holds (four of them; two can be wired here)
const CHIPS = {'74HC08': ['AND', (a, b) => a & b], '74HC32': ['OR', (a, b) => a | b], '74HC00': ['NAND', (a, b) => (a & b) ^ 1], '74HC02': ['NOR', (a, b) => (a | b) ^ 1], '74HC86': ['XOR', (a, b) => a ^ b], '74HC04': ['NOT', a => a ^ 1], '74HC74': ['D flip-flop ×2', null]};
// the 74HC74 uses the pin slots of the gate chips: a = D, b = clock, y = Q of each half; slots 3 and 4 are clear′, preset′ and Q′
const FFKEY = {'1D': 'a1', '1CLK': 'b1', '1Q': 'y1', '2D': 'a2', '2CLK': 'b2', '2Q': 'y2', '1CLR′': 'a3', '1PRE′': 'b3', '1Q′': 'y3', '2CLR′': 'a4', '2PRE′': 'b4', '2Q′': 'y4'};
// one half of a 74HC74: lv(slot) gives 0, 1 or null (nothing wired; clear and preset then count as 1). True when a clock edge loaded D.
function ffStep(p, n, lv, edges){
  const F = p.state.ff || (p.state.ff = {q: [0, 0], pc: [null, null]}), i = n - 1, c = lv('b' + n) ? 1 : 0, clr = lv('a' + (n + 2)), pre = lv('b' + (n + 2));
  const up = edges && c && F.pc[i] === 0; if (edges) F.pc[i] = c;
  if (clr === 0) F.q[i] = 0; else if (pre === 0) F.q[i] = 1; else if (up){ F.q[i] = lv('a' + n) ? 1 : 0; return true; }
  return false;
}
const ffOut = (p, slot) => { const F = p.state.ff || {q: [0, 0]}, n = +slot[1]; return n <= 2 ? F.q[n - 1] : n <= 4 ? F.q[n - 3] ^ 1 : 0; };
// short names printed next to the pins on the bench
const SHORT = {pin: '', k: 'GND', g: 'GND', v: 'VCC', o: '', a: 'GND', b: '5V', sda: 'SDA', scl: 'SCL'};
const BANDS = ['#111', '#7a4a1e', '#d32f2f', '#f57c00', '#fbc02d', '#2e7d32', '#1565c0', '#6a1b9a', '#757575', '#f5f5f5'];
const BANDN = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
function bands(ohm){ ohm = Math.max(1, Math.round(ohm)); const e = Math.max(0, String(ohm).length - 2); const d = Math.round(ohm / Math.pow(10, e)); const s = String(d).padStart(2, '0'); return [+s[0], +s[1], e]; }
const LEDCOL = {red: 0xff2a2a, green: 0x22ff55, blue: 0x3a7bff, yellow: 0xffe03a, white: 0xffffff, orange: 0xff8a1a};
const KEYS = ['123A', '456B', '789C', '*0#D'];

/* ============================== examples ============================== */
const PT = (t, x, z, p, r) => ({t, x, z, r: r || 0, p: p || {}});
const EX = {
  blink: {name: 'Blink', parts: [PT('led', 70, -10, {pin: 13, color: 'red'})], code:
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
  lcd: {name: 'LCD 16×2: hello + timer', parts: [PT('lcd', 0, -78), PT('pot', 80, 0, {pin: 14})], code:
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
  weather: {name: 'Weather station (DHT22 + LCD I2C)', parts: [PT('lcdi2c', 0, -78), PT('dht', 75, 0, {pin: 2})], code:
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
  oled: {name: 'OLED: text, shapes, bouncing ball', parts: [PT('oled', 70, -20)], code:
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
  button: {name: 'Button toggles an LED', parts: [PT('button', 62, 10, {pin: 2, wire: 'gnd'}), PT('led', 80, -15, {pin: 8, color: 'green'})], code:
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
  fade: {name: 'Potentiometer dims an LED (PWM)', parts: [PT('pot', 62, 10, {pin: 14, value: 0.3}), PT('led', 82, -15, {pin: 9, color: 'yellow'})], code:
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
  servo: {name: 'Servo follows a knob', parts: [PT('servo', 75, -18, {pin: 9}), PT('pot', 62, 22, {pin: 14})], code:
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
  sonar: {name: 'Ultrasonic distance on LCD I2C', parts: [PT('sonar', 80, 20, {trig: 9, echo: 10}), PT('lcdi2c', 0, -78)], code:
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
  neo: {name: 'NeoPixel rainbow', parts: [PT('neo', 75, -10, {pin: 6, n: 16, shape: 'ring'})], code:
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
  traffic: {name: 'Traffic light', parts: [PT('led', 64, -20, {pin: 12, color: 'red'}), PT('led', 74, -20, {pin: 11, color: 'yellow'}), PT('led', 84, -20, {pin: 10, color: 'green'})], code:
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
  keypad: {name: 'Keypad password + LCD I2C', parts: [PT('keypad', 15, 92), PT('lcdi2c', 0, -78)], code:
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
  seg: {name: '7-segment counter', parts: [PT('seg7', 75, 0)], code:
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
  melody: {name: 'Buzzer melody', parts: [PT('buzzer', 72, 0, {pin: 8})], code:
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
  rgb: {name: 'RGB LED colour fade', parts: [PT('rgb', 72, -5, {r: 9, g: 10, b: 11})], code:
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
  pir: {name: 'Motion alarm (PIR + buzzer)', parts: [PT('pir', 70, 15, {pin: 2}), PT('buzzer', 85, -20, {pin: 8}), PT('led', 65, -20, {pin: 13})], code:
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
S.bb = Object.assign({size: 'half', color: 'white', split: false, wires: 'auto', style: 'arc', mcu: true}, S.bb || {});
const mcu = () => S.bb.mcu !== false;   // false: no Arduino, an MB102 power module feeds the rails
if (!Array.isArray(S.wires)) S.wires = [];
if (S.guide && !Array.isArray(S.guide.steps)) S.guide = null;
let wid = 1; S.wires.forEach(w => { wid = Math.max(wid, (parseInt(String(w.id).slice(1), 10) || 0) + 1); });
const manual = () => S.bb.wires === 'manual';
// in a step-by-step guide, a part or wire shows once its step is reached
const shown = o => !(S.guide && S.guide.open) || o.step == null || o.step <= S.guide.cur;
let selW = null, wireFrom = null, wireHit = null, tmpWire = null, hoverRing = null, halo = null, NET = null, LV = new Map(), EXT = new Map();
let saveT = 0;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { histMark(); EC.store.set('sim.project', {code: S.code, parts: S.parts.map(p => ({t: p.t, id: p.id, x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, r: p.r, p: p.p, step: p.step})), view: S.view, bb: S.bb, wires: S.wires, guide: S.guide}); }, 300); };
/* undo / redo: every change of the bench (parts, wires, breadboard) is a step; flipping a switch or turning a knob is not */
const INTER = new Set(['on', 'value', 'lux', 'temp', 'hum', 'cm', 'near', 'jx', 'jy', 'ppm', 'wet']);
const HIST = {u: [], r: [], cur: null};
function histNow(){
  const full = JSON.stringify({parts: S.parts.map(p => ({t: p.t, id: p.id, x: p.x, z: p.z, r: p.r, p: p.p, step: p.step})), wires: S.wires, bb: S.bb});
  const key = JSON.stringify([S.parts.map(p => { const q = {}; for (const k in p.p) if (!INTER.has(k) && !(manual() && TYPES[p.t].pins.some(x => x[0] === k))) q[k] = p.p[k]; return [p.t, p.id, Math.round(p.x * 10), Math.round(p.z * 10), p.r || 0, q, p.step]; }), S.wires.map(w => [w.a, w.b, w.c, w.step]), S.bb]);
  return {key, full};
}
function histMark(){
  const n = histNow(); if (HIST.cur && n.key === HIST.cur.key) return;
  if (HIST.cur){ HIST.u.push(HIST.cur); if (HIST.u.length > 120) HIST.u.shift(); HIST.r = []; }
  HIST.cur = n; syncHist();
}
function histFlush(){ if (saveT){ clearTimeout(saveT); saveT = 0; histMark(); } }
function histGo(back){
  histFlush();
  const from = back ? HIST.u : HIST.r, to = back ? HIST.r : HIST.u;
  if (!from.length){ EC.toast && EC.toast(back ? 'Nothing to undo' : 'Nothing to redo'); return; }
  to.push(HIST.cur); HIST.cur = from.pop();
  const d = JSON.parse(HIST.cur.full);
  S.parts = d.parts.map(p => { const q = norm(p); return q; }); S.wires = d.wires; S.bb = d.bb;
  selected = null; selW = null; props.hidden = true;
  if (ready){ setBB(); buildBB(); rebuildAll(); placeCall(); }
  showGuide(); inputChanged(); syncHist();
  EC.store.set('sim.project', {code: S.code, parts: S.parts.map(p => ({t: p.t, id: p.id, x: p.x, z: p.z, r: p.r, p: p.p, step: p.step})), view: S.view, bb: S.bb, wires: S.wires, guide: S.guide});
}
function syncHist(){ const u = $('#arundo'), r = $('#arredo'); if (u){ u.disabled = !HIST.u.length; r.disabled = !HIST.r.length; } }
// delete what is selected: a part or a wire
function delSel(){
  if (selW){ S.wires = S.wires.filter(w => w !== selW); selW = null; props.hidden = true; rebuildWires(); save(); return true; }
  const p = selected; if (!p){ EC.toast && EC.toast('Click a part or a wire first, then Delete'); return false; }
  S.parts = S.parts.filter(x => x !== p); const M = meshes.get(p.id); if (M) scene.remove(M.g); meshes.delete(p.id); pick = pick.filter(o => o.userData.part !== p); select(null); rebuildWires(); save(); return true;
}

/* ============================== markup ============================== */
v.innerHTML = `
<div class="labbar simbar">
  <button class="btn pri" id="arrun" title="Compile and run (Ctrl+Enter)"><svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg><span>Run</span></button>
  <button class="btn" id="arstop" disabled title="Stop"><svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>Stop</button>
  <button class="btn" id="arundo" disabled title="Undo (Ctrl+Z)" aria-label="Undo"><svg class="ln" viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>Undo</button>
  <button class="btn" id="arredo" disabled title="Redo (Ctrl+Shift+Z or Ctrl+Y)" aria-label="Redo"><svg class="ln" viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/></svg>Redo</button>
  <button class="btn" id="ardel" title="Delete the selected part or wire (Delete key)" aria-label="Delete">Delete</button>
  <button class="btn" id="arlogic" title="Build the circuit of the Logic screen with 74HC chips on a breadboard (no Arduino)">Logic → chips</button>
  <select class="inp lsel" id="arex" aria-label="Examples"><option value="">Examples…</option>${Object.entries(EX).map(([k, e]) => `<option value="${k}">${esc(e.name)}</option>`).join('')}</select>
  <button class="btn" id="arcode" aria-pressed="false" title="Show the code of the Arduino (or click the board)"><b>&lt;/&gt;</b> Code</button>
  <button class="btn" id="arbb" title="Breadboard size and colour, and wiring by hand">Breadboard</button>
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
    <div class="ledit"><div id="arsrc"></div></div><div class="dbstat" id="arstb"><button data-er="1" data-ed="errors" title="Show the list of errors (F8 goes to the next)" disabled>No errors</button><span class="dbsp"></span><button data-ed="format" title="Tidy the indentation (Ctrl+K, Ctrl+D)">Format</button><button data-ed="find" title="Find and replace (Ctrl+F)">Find</button><span data-ln="1">Ln 1, Col 1</span></div>
    <div class="serr" id="arerr" role="alert" hidden></div>
  </div>
  <div class="lpane spbench" data-pane="bench">
    <div class="sstage" id="arstage"><div class="sload" id="arload">Loading the 3D bench…</div></div>
    <div class="shole" id="arhole" hidden></div>
    <div class="sguide" id="arguide" hidden aria-live="polite"></div>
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

const src = $('#arsrc'), stat = $('#arstat'), errBox = $('#arerr'), sout = $('#arout'), stage = $('#arstage'), props = $('#arprops'), hint = $('#arhint');

/* ---------- editor ---------- */
/* the compiler checks the sketch while it is written */
const compiler = () => EC.inoCC ? Promise.resolve() : new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'js/ino-cc.js' + VER; s.onload = ok; s.onerror = () => bad(new Error('ino-cc.js')); document.head.appendChild(s); });
EC.codeEditor(src, {label: 'Arduino code', lang: 'ino', fresh: true, status: $('#arstb'), format: EC.codesense.ino.format, hint: 'void setup() { }',
  env: () => ({cc: EC.inoCC}),
  check: async t => { if (!t.trim()) return []; await compiler(); const r = EC.inoCC.tryCompile(t), L = t.split('\n'); if (!r.ok) return [EC.codesense.ino.place(t, r.error, r.line || 1, {})]; return (r.warnings || []).map(w => { let a = 0; for (let i = 0; i < w.line - 1 && i < L.length; i++) a += L[i].length + 1; const row = L[w.line - 1] || ''; return {from: a + row.length - row.trimStart().length, to: a + row.length, msg: w.msg, warn: true}; }); }});
let errLine = 0;
src.value = S.code;
src.addEventListener('input', () => { S.code = src.value; if (errLine){ errLine = 0; errBox.hidden = true; } save(); });
function showError(msg, line){
  errLine = line || 0;
  errBox.hidden = false; if (!narrow()) grid.classList.add('code'), $('#arcode').setAttribute('aria-pressed', 'true');
  errBox.innerHTML = `<b>${line ? 'line ' + line + ': ' : ''}error:</b> ${esc(msg)}${line ? ' <button class="btn sm" id="argo">Show</button>' : ''}`;
  const g = $('#argo'); if (g) g.onclick = () => goLine(line);
}
function goLine(line){
  showTab('code');
  src.start().then(() => src.goLine(line));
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
  if (p.t === 'ic') return;   // the chip has its pin numbers and names printed on it
  T2.pins.forEach(([k, lab]) => { if (M.A[k]) list.push([k, (SHORT[k] !== undefined && SHORT[k] !== '' ? SHORT[k] : lab.split(' ')[0].replace(/[()]/g, '')).slice(0, 6), p.p[k] < 0 || p.p[k] >= 100 || manual() ? '' : pinName(p.p[k]), SIGCOL[((p.p[k] % 20) + 20) % 20]]); });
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
const P = 2.54, LET = 'abcdefghij';
const BBSIZES = {none: {n: 0, name: 'No breadboard'}, mini: {n: 17, rails: false, name: 'Mini (170 holes)'}, half: {n: 30, rails: true, name: 'Half (400 holes)'}, full: {n: 63, rails: true, name: 'Full (830 holes)'}, long: {n: 126, rails: true, name: 'Two full boards (1660 holes)'}};
const BBCOLS = {white: ['White', 0xe9e6de, '#f2f0ea', '#2b2b2b', '#5f5e59'], black: ['Black', 0x242426, '#2a2a2c', '#060606', '#d0d0d0'], blue: ['Clear blue', 0x8fbfe3, '#a5cdea', '#1c4766', '#163a54'], red: ['Red', 0xb3342a, '#c0392b', '#2a0805', '#ffe3df'], green: ['Green', 0x2e7d4f, '#33885a', '#0b2716', '#e6ffe9']};
const BB = {x: 105, z: 5, w: 82, d: 55, h: 8.5, n: 30, rails: true};
let HOLES = new Map(), HOLEL = [];
// a rail has groups of five holes with a gap between them
const railHas = col => ((col - 1) % 63) % 6 !== 5;
function setBB(){
  const z = BBSIZES[S.bb.size] || BBSIZES.half;
  BB.n = z.n; BB.rails = !!z.rails; HOLES = new Map(); HOLEL = [];
  if (!BB.n){ BB.w = BB.d = 0; return; }
  BB.w = (BB.n - 1) * P + 11; BB.d = BB.rails ? 20 * P : 14 * P; BB.x = 62.67 + BB.w / 2; BB.z = 5;
  const cx = i => BB.x + (i - (BB.n - 1) / 2) * P;
  const lz = r => BB.z + (r < 5 ? -1.5 - (4 - r) : 1.5 + (r - 5)) * P;
  const add = (id, x, z, strip) => { const h = {id, x, z, strip}; HOLES.set(id, h); HOLEL.push(h); };
  for (let i = 0; i < BB.n; i++) for (let r = 0; r < 10; r++) add(LET[r] + (i + 1), cx(i), lz(r), (r < 5 ? 'L' : 'R') + (i + 1));
  if (BB.rails){
    // top: − outer, + inner; bottom: − inner, + outer (red and blue lines say which)
    const cut = S.bb.size === 'long' ? 63 : S.bb.split ? Math.ceil(BB.n / 2) : 1e9;
    for (let i = 0; i < BB.n; i++){
      if (!railHas(i + 1)) continue;
      const side = i < cut ? '' : '2';
      [['tn', -8.5], ['tp', -7.5], ['bn', 7.5], ['bp', 8.5]].forEach(([k, zz]) => add(k + (i + 1), cx(i), BB.z + zz * P, k + side));
    }
  }
}
const heightAt = (x, z) => (BB.n && Math.abs(x - BB.x) < BB.w / 2 && Math.abs(z - BB.z) < BB.d / 2) ? BB.h : 0;
function holeNear(x, z, tol){ let best = null, bd = tol * tol; for (const h of HOLEL){ const d = (h.x - x) * (h.x - x) + (h.z - z) * (h.z - z); if (d < bd){ bd = d; best = h; } } return best; }
const railName = id => ({tn: '− top rail', tp: '+ top rail', bn: '− bottom rail', bp: '+ bottom rail'})[id.slice(0, 2)];
function buildPSU(){
  if (board.psu){ scene.remove(board.psu); board.psu.traverse(o => { if (o.geometry) o.geometry.dispose(); }); board.psu = null; }
  if (board.g){ board.g.visible = mcu(); }
  if (mcu() || !BB.n) return;
  // MB102: a green board on the left end of the breadboard, its pins in both pairs of rails
  const g = new T.Group(), x0 = BB.x - BB.w / 2, w = 26;
  const pcb = new T.Mesh(new T.BoxGeometry(w, 1.6, BB.d), new T.MeshStandardMaterial({color: 0x1b5e20, roughness: .6})); pcb.position.set(x0 - w / 2 + 3, BB.h + 5, BB.z); g.add(pcb);
  const blk = new T.MeshStandardMaterial({color: 0x202020, roughness: .5}), met = new T.MeshStandardMaterial({color: 0xb0b6bd, metalness: .7, roughness: .35});
  const jack = new T.Mesh(new T.BoxGeometry(12, 9, 9), blk); jack.position.set(x0 - w + 8, BB.h + 10, BB.z - 6); g.add(jack);
  const usb = new T.Mesh(new T.BoxGeometry(6, 3, 8), met); usb.position.set(x0 - w + 6, BB.h + 7.3, BB.z + 9); g.add(usb);
  const sw = new T.Mesh(new T.BoxGeometry(5, 4, 5), new T.MeshStandardMaterial({color: 0xeeeeee})); sw.position.set(x0 - 6, BB.h + 7.8, BB.z + 2); g.add(sw);
  const led = new T.Mesh(new T.SphereGeometry(1.2, 12, 8), new T.MeshStandardMaterial({color: 0x330000, emissive: 0xff2020, emissiveIntensity: 2})); led.position.set(x0 - 13, BB.h + 6.4, BB.z + 4); g.add(led);
  for (const zz of [-8.5, -7.5, 7.5, 8.5]){ const pin = new T.Mesh(new T.BoxGeometry(.7, 5, .7), met); pin.position.set(x0 + 2.2, BB.h + 2, BB.z + zz * P); g.add(pin); }
  const t = flatText('MB102 · 5 V', 2.6, '#ffffff'); t.position.set(x0 - w / 2 + 2, BB.h + 5.9, BB.z - 1); t.rotation.z = Math.PI / 2; g.add(t);
  const t2 = flatText('both rails 5 V', 1.6, '#c8e6c9'); t2.position.set(x0 - w / 2 + 6.5, BB.h + 5.9, BB.z - 1); t2.rotation.z = Math.PI / 2; g.add(t2);
  board.psu = g; scene.add(g); dirty = true;
}
function buildBB(){
  buildPSU();
  if (board.bb){ scene.remove(board.bb); board.bb.geometry.dispose(); [].concat(board.bb.material).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); board.bb = null; }
  if (!BB.n) return;
  const C = BBCOLS[S.bb.color] || BBCOLS.white;
  const k = Math.min(14, 3900 / BB.w);
  const x0 = BB.x - BB.w / 2, z0 = BB.z - BB.d / 2;
  const tex = canvasTex(Math.round(BB.w * k), Math.round(BB.d * k), (c, w, h) => {
    const X = x => (x - x0) * k, Z = zz => (zz - z0) * k;
    c.fillStyle = C[2]; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(0, Z(BB.z - .8 * P), w, 1.6 * P * k);
    c.fillStyle = C[3];
    for (const q of HOLEL) c.fillRect(X(q.x) - .5 * k, Z(q.z) - .5 * k, k, k);
    c.fillStyle = C[4]; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `600 ${1.35 * k}px system-ui, sans-serif`;
    const nz = BB.rails ? 6.35 : 6.5;
    for (let i = 1; i <= BB.n; i++){ if (i !== 1 && i % 5) continue; const x = X(BB.x + (i - 1 - (BB.n - 1) / 2) * P); c.fillText(String(i), x, Z(BB.z - nz * P)); c.fillText(String(i), x, Z(BB.z + nz * P)); }
    for (let r = 0; r < 10; r++){ const zz = Z(HOLES.get(LET[r] + 1).z); c.fillText(LET[r], X(x0 + 2.4), zz); c.fillText(LET[r], X(x0 + BB.w - 2.4), zz); }
    if (BB.rails){
      const line = (zz, col) => { c.fillStyle = col; c.fillRect(X(x0 + 4), Z(BB.z + zz * P) - .14 * k, (BB.w - 8) * k, .28 * k); };
      line(-9.3, '#1c6fd6'); line(-6.85, '#e03131'); line(6.85, '#1c6fd6'); line(9.3, '#e03131');
      c.font = `700 ${2 * k}px system-ui, sans-serif`;
      [[-8.5, '−', '#1c6fd6'], [-7.5, '+', '#e03131'], [7.5, '−', '#1c6fd6'], [8.5, '+', '#e03131']].forEach(([zz, t, col]) => { c.fillStyle = col; c.fillText(t, X(x0 + 2.2), Z(BB.z + zz * P)); c.fillText(t, X(x0 + BB.w - 2.2), Z(BB.z + zz * P)); });
      if (S.bb.size === 'long' || S.bb.split){ const cut = S.bb.size === 'long' ? 63 : Math.ceil(BB.n / 2); const xc = X(BB.x + (cut - .5 - (BB.n - 1) / 2) * P); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(xc - .15 * k, 0, .3 * k, Z(BB.z - 6.9 * P)); c.fillRect(xc - .15 * k, Z(BB.z + 6.9 * P), .3 * k, h); }
    }
  });
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4);
  const side = mat(C[1]);
  const m = new T.Mesh(new T.BoxGeometry(BB.w, BB.h, BB.d), [side, side, new T.MeshStandardMaterial({map: tex, roughness: .8}), side, side, side]);
  m.position.set(BB.x, BB.h / 2, BB.z); m.receiveShadow = true; m.castShadow = true; m.userData.bb = 1;
  board.bb = m; scene.add(m);
}
function buildBench(){
  const g = new T.Group();
  const tg = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#1b2330'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,160,220,.10)'; c.lineWidth = 2; for (let i = 0; i <= w; i += 32){ c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } });
  tg.wrapS = tg.wrapT = 1000; tg.repeat.set(4, 4);
  const table = new T.Mesh(new T.PlaneGeometry(1200, 1200), new T.MeshStandardMaterial({map: tg, roughness: .95}));
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true; table.name = 'table'; g.add(table);
  board.table = table;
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
      A.pin = [0, 0, 0]; A.o = [-2.54, 0, 0]; A.g = [2.54, 0, 0];
      upd = () => { lever.position.x = p.p.on ? -2.8 : 2.8; };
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
      const names = EC.lseq.PINNAMES(chip[1] ? chip[0] : 'FF');
      // DIP-14: pins 1–7 along the front, 8–14 back from the right; the number and name of each pin is printed beside it
      const pinXZ = n => n <= 7 ? [-7.62 + (n - 1) * 2.54, 3.81] : [7.62 - (n - 8) * 2.54, -3.81];
      for (let n = 1; n <= 14; n++){ const [x, z] = pinXZ(n); g.add(box(.6, 3.2, 1.2, metal, x, 0, z)); const t = flatText(n + ' ' + names[n - 1], 1.1, n === 7 || n === 14 ? '#ff8a80' : '#b3e5fc'); t.position.set(x, 4.05, z * .5); t.rotation.z = Math.PI / 2; g.add(t); }
      names.forEach((nm, i) => { const [x, z] = pinXZ(i + 1); const key = nm === 'GND' ? 'g' : nm === 'VCC' ? 'v' : FFKEY[nm] && !chip[1] ? FFKEY[nm] : nm[1].toLowerCase() + nm[0]; A[key] = [x, 0, z]; });
      break;
    }
    case 'resistor': case 'capacitor': case 'diode': case 'npn': {
      const lead = mat(0xb8bcc4, {metalness: .8, roughness: .35});
      if (p.t === 'resistor'){
        const bd = new T.Mesh(new T.CapsuleGeometry(1.4, 4.4, 6, 16), mat(0xd9c29a, {roughness: .5})); bd.rotation.z = Math.PI / 2; bd.position.y = 2.5; bd.castShadow = true; g.add(bd); addHit(bd, 'body');
        const [d1, d2, e] = bands(p.p.ohm);
        [d1, d2, Math.min(9, e)].forEach((c, i) => { const r = new T.Mesh(new T.CylinderGeometry(1.48, 1.48, .55, 16), mat(BANDS[c])); r.rotation.z = Math.PI / 2; r.position.set(-1.8 + i * 1.1, 2.5, 0); g.add(r); });
        const gd = new T.Mesh(new T.CylinderGeometry(1.48, 1.48, .55, 16), mat(0xc9a227, {metalness: .7})); gd.rotation.z = Math.PI / 2; gd.position.set(2, 2.5, 0); g.add(gd);
        g.add(box(10.16, .5, .5, lead, 0, 2.25, 0)); g.add(box(.5, 2.5, .5, lead, -5.08, 0, 0)); g.add(box(.5, 2.5, .5, lead, 5.08, 0, 0));
        A.pin = [-5.08, 0, 0]; A.k = [5.08, 0, 0];
      } else if (p.t === 'capacitor'){
        const bd = cyl(3.2, 9, mat(0x1f3fa8, {roughness: .4}), 0, 1.5, 0); g.add(bd); addHit(bd, 'body');
        g.add(cyl(3.25, .3, mat(0xc0c4cc, {metalness: .6}), 0, 10.4, 0));
        const st = box(1.4, 9, .2, mat(0xd0d0d0), 0, 1.5, 3.15); st.position.x = 2.3; g.add(st);
        g.add(box(.5, 2, .5, lead, -1.27, 0, 0)); g.add(box(.5, 2, .5, lead, 1.27, 0, 0));
        A.pin = [-1.27, 0, 0]; A.k = [1.27, 0, 0];
      } else if (p.t === 'diode'){
        const bd = new T.Mesh(new T.CylinderGeometry(1.3, 1.3, 5, 16), mat(0x151515, {roughness: .4})); bd.rotation.z = Math.PI / 2; bd.position.y = 2.2; g.add(bd); addHit(bd, 'body');
        const bandm = new T.Mesh(new T.CylinderGeometry(1.33, 1.33, .8, 16), mat(0xd0d0d0)); bandm.rotation.z = Math.PI / 2; bandm.position.set(1.8, 2.2, 0); g.add(bandm);
        g.add(box(10.16, .5, .5, lead, 0, 1.95, 0)); g.add(box(.5, 2.2, .5, lead, -5.08, 0, 0)); g.add(box(.5, 2.2, .5, lead, 5.08, 0, 0));
        A.pin = [-5.08, 0, 0]; A.k = [5.08, 0, 0];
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
const WCOL = [0xff9800, 0x8e24aa, 0x1e88e5, 0x43a047, 0xfdd835, 0x00acc1, 0xd81b60, 0x8d6e63, 0x90a4ae, 0xf5f5f5];
let wirePick = [];
function anchorWorld(p, k){ const M = meshes.get(p.id); if (!M || !M.A[k]) return null; return new T.Vector3(...M.A[k]).applyMatrix4(M.g.matrixWorld); }
function endPos(key){
  if (!key) return null;
  if (key.startsWith('bb:')){ const h = HOLES.get(key.slice(3)); return h ? new T.Vector3(h.x, BB.h, h.z) : null; }
  if (key.startsWith('h:')){ const k = key.slice(2); return HDR[k] ? hdrPos(k) : null; }
  if (key.startsWith('p:')){ const [, id, k] = key.split(':'); const p = S.parts.find(q => q.id === id); return p && shown(p) ? anchorWorld(p, k) : null; }
  return null;
}
function endLabel(key){
  if (key.startsWith('bb:')){ const id = key.slice(3); return /^[tb][np]/.test(id) ? `${id} (${railName(id)})` : id; }
  if (key.startsWith('h:')){ const k = key.slice(2); return 'Arduino ' + hdrLabel(k); }
  const [, id, k] = key.split(':'); const p = S.parts.find(q => q.id === id); if (!p) return key;
  const T2 = TYPES[p.t], pin = T2.pins.find(x => x[0] === k), fx = T2.fixed.find(x => x[0] === k);
  return `${T2.name}: ${pin ? pin[1] : fx ? fx[1] : k}`;
}
const hdrLabel = k => /^\d+$/.test(k) ? pinName(+k) : /^GND/.test(k) ? 'GND' : k === 'SDAT' ? 'SDA' : k === 'SCLT' ? 'SCL' : k === '3V3' ? '3.3V' : k;
const isGndKey = k => /^h:GND/.test(k) || /^bb:[tb]n/.test(k);
const is5VKey = k => /^h:(5V|3V3|VIN)$/.test(k) || /^bb:[tb]p/.test(k);
// a jumper wire between two points: an arch, or flat steps along the board
function jumper(a, b, col, id, M2){
  const g = new T.Group(), up = new T.Vector3(0, 1, 0);
  const m = M2 || mat(col, {roughness: .45});
  const seg = (p1, p2, r) => { const len = p1.distanceTo(p2); if (len < .05) return; const c = new T.Mesh(new T.CylinderGeometry(r, r, len, 10), m); c.position.copy(p1).add(p2).multiplyScalar(.5); c.quaternion.setFromUnitVectors(up, new T.Vector3().subVectors(p2, p1).normalize()); c.castShadow = true; c.userData.wire = id; g.add(c); };
  const joint = (q, r) => { const sp = new T.Mesh(new T.SphereGeometry(r, 10, 8), m); sp.position.copy(q); sp.userData.wire = id; g.add(sp); };
  const capM = mat(0x161616, {roughness: .6});
  [a, b].forEach(q => { const cap = box(1.5, 2.6, 1.5, capM, q.x, q.y, q.z); cap.userData.wire = id; g.add(cap); });
  const a2 = a.clone().setY(a.y + 2.6), b2 = b.clone().setY(b.y + 2.6);
  if (S.bb.style === 'flat'){
    const y = Math.max(a.y, b.y) + 2.6;
    const pts = [a2.clone().setY(y), new T.Vector3(b.x, y, a.z), new T.Vector3(b.x, y, b.z)];
    seg(a2, pts[0], .55); seg(pts[0], pts[1], .55); seg(pts[1], pts[2], .55); seg(pts[2], b2, .55);
    pts.forEach(q => joint(q, .55));
  } else {
    const d = a.distanceTo(b), lift = Math.max(a.y, b.y) + 3.5 + Math.min(30, d * .22);
    const pts = [a2, a2.clone().lerp(b2, .2).setY(lift * .85 + a2.y * .15), a2.clone().lerp(b2, .5).setY(lift), a2.clone().lerp(b2, .8).setY(lift * .85 + b2.y * .15), b2];
    const t = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, .55, 8, false), m); t.castShadow = true; t.userData.wire = id; g.add(t);
  }
  return g;
}
function rebuildWires(){
  if (wires){ scene.remove(wires); wires.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  wires = new T.Group(); wirePick = [];
  const gndSlots = ['GND', 'GND2', 'GNDT']; let gi = 0;
  const wm = {};
  const WM = c => wm[c] || (wm[c] = mat(c, {roughness: .45}));
  for (const p of S.parts){
    if (manual()) break;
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
  if (manual()) for (const w of S.wires){
    if (!shown(w)) continue;
    const a = endPos(w.a), b = endPos(w.b); if (!a || !b) continue;
    const j = jumper(a, b, w.c, w.id, w === selW ? mat(w.c, {emissive: 0x46a8ff, emissiveIntensity: .6}) : WM(w.c));
    j.traverse(o => { if (o.isMesh) wirePick.push(o); });
    wires.add(j);
  }
  scene.add(wires); dirty = true;
  applyNets();
  markGuide();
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
  scene.add(buildBench()); setBB(); buildBB();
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
  for (const p of S.parts) if (shown(p)) addMesh(p);
  scene.updateMatrixWorld(true);
  rebuildWires();
}
function addMesh(p){
  const M = buildPart(p); meshes.set(p.id, M); scene.add(M.g); pick.push(...M.hit);
  M.g.traverse(o => { if (o.isMesh && !o.userData.part && o.geometry.type !== 'TorusGeometry') o.userData = {part: p, role: 'body'}; if (o.isMesh) pick.push(o); });
  M.upd(rt && !rt.error ? vrt(rt) : null, performance.now());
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
  const bx = mcu() ? new T.Box3().setFromObject(board.g) : new T.Box3();
  if (board.bb) bx.expandByObject(board.bb);
  if (board.psu) bx.expandByObject(board.psu);
  if (bx.isEmpty()) bx.setFromObject(board.g);
  for (const [, M] of meshes) bx.expandByObject(M.g);
  const cx = (bx.min.x + bx.max.x) / 2, cz = (bx.min.z + bx.max.z) / 2, gp = guidePad();
  const aim = () => { const s2 = gp * cam.dist * Math.tan(camera.fov * Math.PI / 360) * camera.aspect; cam.tx = cx - Math.cos(cam.yaw) * s2; cam.tz = cz + Math.sin(cam.yaw) * s2; };
  aim();
  const pts = [];
  for (const x of [bx.min.x, bx.max.x]) for (const y of [0, bx.max.y + 12]) for (const z of [bx.min.z, bx.max.z]) pts.push(new T.Vector3(x, y, z));
  const fits = () => { aim(); placeCam(); camera.updateMatrixWorld(); return pts.every(q => { const v = q.clone().project(camera); return Math.abs(v.x - gp) < .9 * (1 - gp) && Math.abs(v.y) < .86 && v.z < 1; }); };
  let lo = 60, hi = 2400;
  for (let i = 0; i < 22; i++){ cam.dist = (lo + hi) / 2; if (fits()) hi = cam.dist; else lo = cam.dist; }
  cam.dist = hi; aim(); placeCam();
}
// the part of the bench's width (from the left) that the step-by-step guide covers: the view keeps the parts beside it
function guidePad(){ if (!gel || gel.hidden) return 0; const r = stage.getBoundingClientRect(), g = gel.getBoundingClientRect(); return r.width > 700 && g.width ? Math.min(.45, (g.right - r.left + 8) / r.width) : 0; }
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
    const hs = raycaster.intersectObjects(pick.concat(mcu() ? board.pick || [] : [], wirePick, board.bb ? [board.bb] : []), false);
    // a part under a wire still gets the press: wires arch over parts
    const h = hs[0] && hs[0].object.userData.wire ? hs.find(x => x.object.userData.part) || hs[0] : hs[0];
    const hp = h && h.object.userData.part;
    if (e.button === 0 && !e.shiftKey){
      const cp = nearestConn(e, null);
      if (cp && (!hp || cp.key.startsWith('p:' + hp.id + ':'))){ mode = 'wire'; wireFrom = cp; hoverAt(null); return; }
    }
    if (h && h.object.userData.wire && e.button === 0){ mode = 'wiresel'; wireHit = h.object.userData.wire; return; }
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
    if (!ptrs.has(e.pointerId)){ if (e.pointerType === 'mouse' && !ptrs.size) hoverMove(e); return; }
    ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
    const dx = e.clientX - last.x, dy = e.clientY - last.y; last = {x: e.clientX, y: e.clientY};
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) moved = true;
    if (mode === 'pinch' && ptrs.size === 2){ const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch){ cam.dist = Math.max(40, Math.min(2400, cam.dist * pinch / d)); } pinch = d; placeCam(); return; }
    if ((mode === 'board' || mode === 'wiresel') && moved) mode = 'orbit';
    if (mode === 'wire'){ wireDrag(e); return; }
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
      snapPart(dragPart);
      if (!bindPointer.wt){ bindPointer.wt = requestAnimationFrame(() => { bindPointer.wt = 0; rebuildWires(); if (selected) markSel(); }); }
      dirty = true;
    }
  });
  const up = e => {
    ptrs.delete(e.pointerId);
    if (mode === 'press'){ releaseAll(); }
    else if (mode === 'stick' && !moved && dragPart){ const p = dragPart; p.state.down = 1; inputChanged(); meshes.get(p.id).upd(rt, 0); setTimeout(() => { p.state.down = 0; inputChanged(); meshes.get(p.id) && meshes.get(p.id).upd(rt, 0); dirty = true; }, 250); }
    else if (mode === 'board' && !moved){ showCode(true); }
    else if (mode === 'wire'){ wireEnd(e); }
    else if (mode === 'wiresel' && !moved){ selectWire(S.wires.find(w => w.id === wireHit) || null); }
    else if (mode === 'part' && dragPart){
      if (!moved){
        if (dragPart.role === 'toggle'){ dragPart.p.on = dragPart.p.on ? 0 : 1; meshes.get(dragPart.id).upd(rt, 0); inputChanged(); save(); }
        if (dragPart.role === 'near'){ dragPart.p.near = dragPart.p.near ? 0 : 1; meshes.get(dragPart.id).upd(rt, 0); inputChanged(); save(); }
        if (dragPart.role === 'motion'){ const p = dragPart; p.state.motion = 1; inputChanged(); clearTimeout(p.state.mt); p.state.mt = setTimeout(() => { p.state.motion = 0; inputChanged(); dirty = true; }, 2500); }
        select(dragPart);
      } else { save(); rebuildWires(); markSel(); }
    } else if ((mode === 'orbit' || mode === 'pan') && !moved){ select(null); }
    if (mode === 'part' && dragPart && moved) rebuildWires();
    if (!ptrs.size){ mode = null; dragPart = null; }
    dirty = true;
  };
  function releaseAll(){ for (const p of S.parts){ if (p.state.down){ p.state.down = 0; } if (p.state.key){ p.state.key = null; const d = matchDev(rt, p); if (d) d.release(); } } inputChanged(); dirty = true; }
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', () => hoverAt(null));
  el.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(40, Math.min(2400, cam.dist * Math.exp(e.deltaY * .0012))); placeCam(); }, {passive: false});
}

/* ---------- properties panel ---------- */
function select(p){
  selected = p; if (p) props.dataset.kind = 'part';
  if (selW){ const w = selW; selW = null; if (ready && w) rebuildWires(); }
  if (ready) markSel();
  if (!p){ props.hidden = true; return; }
  const T2 = TYPES[p.t];
  const pinSel = (k, lab) => `<label class="sfield"><span>${esc(lab)}</span><select class="inp" data-pk="${k}">${PINS.map(n => `<option value="${n}"${p.p[k] === n ? ' selected' : ''}>${pinName(n)}${PWMS.has(n) ? ' ~' : ''}</option>`).join('')}</select></label>`;
  const rng = (k, lab, min, max, step, unit) => `<label class="sfield"><span>${esc(lab)} <b data-pv="${k}">${p.p[k]}${unit || ''}</b></span><input type="range" min="${min}" max="${max}" step="${step}" value="${p.p[k]}" data-pr="${k}" data-unit="${unit || ''}"></label>`;
  const opt = (k, lab, list) => `<label class="sfield"><span>${esc(lab)}</span><select class="inp" data-po="${k}">${list.map(([v, n]) => `<option value="${v}"${String(p.p[k]) === String(v) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  let h = `<div class="sph"><b>${esc(T2.name)}</b><button class="xbtn" data-pact="close" aria-label="Close">×</button></div>`;
  const MA = (meshes.get(p.id) || {}).A;
  const pinsHere = T2.pins.filter(([k]) => !MA || MA[k]).map(q => p.t === 'ic' && p.p.chip === '74HC74' ? [q[0], Object.keys(FFKEY).find(n => FFKEY[n] === q[0]) || q[1], q[2]] : q);
  if (manual()) h += pinsHere.map(([k, lab]) => `<p class="sfield"><span>${esc(lab)}</span><b>${p.p[k] >= 0 && p.p[k] < 100 ? pinName(p.p[k]) : p.p[k] >= 100 ? 'wired (no Arduino pin)' : 'not wired'}</b></p>`).join('') + '<p class="sfix">Wired by hand: press a hole or a pin and drag to another one.</p>';
  else h += pinsHere.map(([k, lab]) => pinSel(k, lab)).join('');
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
    case 'diode': case 'npn': h += (p.t === 'npn' ? '<p class="sfix">With “My wires” it works as a switch: emitter to GND, collector to the ground side of an LED, motor, buzzer or relay whose + side is on 5V, and the base to an output pin (PWM works too).</p>' : '<p class="sfix">With “My wires” it lets the level through from the anode to the cathode (the end with the band) only.</p>') + '<p class="sfix">Currents are worked out in the Circuits screen.</p><button class="btn sm" data-pact="toelec">Open Circuits</button>'; break;
  }
  const status = partStatus(p); if (status) h += `<p class="swarn">${esc(status)}</p>`;
  h += `<div class="row"><button class="btn sm" data-pact="rot">⟳ Rotate</button><button class="btn sm" data-pact="del">Delete</button></div>`;
  props.innerHTML = h; props.hidden = false;
}
function partStatus(p){
  if (manual() && p.state.miss) return 'Not powered: wire ' + p.state.miss.join(', ') + '.';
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
  if (b.dataset.pact === 'rot'){ p.r = ((p.r || 0) + 1) % 4; rebuildPart(p); snapPart(p); rebuildWires(); save(); }
  if (b.dataset.pact === 'del'){ selected = p; selW = null; delSel(); }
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
  S.parts.push(p); if (ready){ addMesh(p); scene.updateMatrixWorld(true); snapPart(p); rebuildWires(); }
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
      if (manual()){ const x = extPin(pin); if (x !== null) return x; }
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
      if (manual()) solveLevels();
      else for (const p of S.parts) if (p.t === 'ic' && p.p.chip === '74HC74'){ const lv = k => { const q = p.p[k]; if (q == null || q < 0) return null; const o = rt.pinOut(q); return o === null ? null : o >= .5 ? 1 : 0; }; ffStep(p, 1, lv, true); ffStep(p, 2, lv, true); dirty = true; }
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
function inputChanged(){ if (manual()) solveLevels(); if (rt && !rt.done) rt.inputChanged(); dirty = true; }
// a 74HC gate drives its output pin from the levels the Arduino puts on its inputs
function icOut(p, pin){
  const chip = CHIPS[p.p.chip] || CHIPS['74HC08'];
  for (const n of [1, 2, 3, 4, 5, 6]){
    if (p.p['y' + n] !== pin || pin < 0) continue;
    const lv = k => { const q = p.p[k + n]; if (q < 0 || !rt) return 0; const o = rt.pinOut(q); return o === null ? 0 : (o >= .5 ? 1 : 0); };
    if (!chip[1]) return ffOut(p, 'y' + n);
    return chip[1](lv('a'), lv('b'));
  }
  return null;
}
/* ---------- connection points, wires by hand, nets ---------- */
const HDRKEYS = Array.from({length: 20}, (_, i) => String(i)).concat(['5V', '3V3', 'GND', 'GND2', 'GNDT', 'VIN', 'AREF', 'IOREF', 'SDAT', 'SCLT']);
function connPoints(){
  const out = [];
  for (const h of HOLEL) out.push({key: 'bb:' + h.id, v: new T.Vector3(h.x, BB.h, h.z)});
  if (mcu()) for (const k of HDRKEYS) out.push({key: 'h:' + k, v: hdrPos(k)});
  for (const p of S.parts){
    const M = meshes.get(p.id); if (!M) continue;
    for (const k in M.A){ const w = anchorWorld(p, k); if (BB.n && heightAt(w.x, w.z) && holeNear(w.x, w.z, .9)) continue; out.push({key: 'p:' + p.id + ':' + k, v: w}); }
  }
  return out;
}
// the connection point under the pointer; none when the holes are too small on the screen to aim at
function nearestConn(e, skip, far){
  const r = renderer.domElement.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  const scr = v3 => { const q = v3.clone().project(camera); return [(q.x + 1) / 2 * r.width, (1 - q.y) / 2 * r.height, q.z]; };
  let lim = far ? 22 : 11;
  if (BB.n){ const a = scr(new T.Vector3(BB.x, BB.h, BB.z)), b = scr(new T.Vector3(BB.x + P, BB.h, BB.z)); const sp = Math.hypot(a[0] - b[0], a[1] - b[1]); lim = Math.min(lim, sp * (far ? .7 : .48)); if (sp < 6 && !far) lim = Math.min(lim, 5); }
  let best = null, bd = lim * lim;
  for (const c of connPoints()){ if (skip && c.key === skip) continue; const [x, y, z] = scr(c.v); if (z > 1) continue; const d = (x - mx) * (x - mx) + (y - my) * (y - my); if (d < bd){ bd = d; best = c; } }
  return best;
}
const tip = $('#arhole');
function hoverAt(c, e, extra){
  if (!c){ tip.hidden = true; if (hoverRing){ hoverRing.visible = false; dirty = true; } return; }
  if (!hoverRing){ hoverRing = new T.Mesh(new T.RingGeometry(.85, 1.5, 24), new T.MeshBasicMaterial({color: 0xffc21a, transparent: true, opacity: .95, depthTest: false})); hoverRing.rotation.x = -Math.PI / 2; hoverRing.renderOrder = 9; scene.add(hoverRing); }
  hoverRing.visible = true; hoverRing.position.copy(c.v).setY(c.v.y + .25); dirty = true;
  const r = stage.getBoundingClientRect();
  tip.hidden = false; tip.textContent = (extra ? extra + ' → ' : '') + endLabel(c.key);
  tip.style.left = Math.min(r.width - 10, Math.max(4, e.clientX - r.left + 14)) + 'px'; tip.style.top = Math.max(4, e.clientY - r.top - 30) + 'px';
}
let hvT = 0;
function hoverMove(e){ if (hvT) return; hvT = requestAnimationFrame(() => { hvT = 0; hoverAt(nearestConn(e), e); }); }
function wireDrag(e){
  const c = nearestConn(e, wireFrom.key, true);
  const a = wireFrom.v, b = c ? c.v : (groundPoint(e, BB.n ? BB.h : 0) || a);
  if (tmpWire){ scene.remove(tmpWire); tmpWire.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  tmpWire = jumper(a, b, 0xffc21a, 'tmp'); scene.add(tmpWire); dirty = true;
  if (c) hoverAt(c, e, endLabel(wireFrom.key)); else { hoverAt(null); tip.hidden = false; tip.textContent = endLabel(wireFrom.key) + ' → …'; const r = stage.getBoundingClientRect(); tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top - 30) + 'px'; }
}
function wireEnd(e){
  if (tmpWire){ scene.remove(tmpWire); tmpWire.traverse(o => { if (o.geometry) o.geometry.dispose(); }); tmpWire = null; }
  const c = nearestConn(e, wireFrom.key, true); hoverAt(null);
  if (c) addWire(wireFrom.key, c.key);
  wireFrom = null; dirty = true;
}
function addWire(a, b, col){
  if (!manual()) toManual(true);
  if (S.wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) return null;
  const c = col != null ? col : isGndKey(a) || isGndKey(b) ? 0x212121 : is5VKey(a) || is5VKey(b) ? 0xe53935 : WCOL[S.wires.length % WCOL.length];
  const w = {id: 'w' + (wid++), a, b, c};
  S.wires.push(w); rebuildWires(); save(); EC.fx.chime && EC.fx.chime(1.6);
  return w;
}
function selectWire(w){
  select(null); selW = w; rebuildWires();
  if (!w){ props.hidden = true; return; }
  props.dataset.kind = 'wire';
  props.innerHTML = `<div class="sph"><b>Wire</b><button class="xbtn" data-wact="close" aria-label="Close">×</button></div>
  <p class="sfix">${esc(endLabel(w.a))}<br>→ ${esc(endLabel(w.b))}</p>
  <label class="sfield"><span>Colour</span><select class="inp" data-wc>${[['Red', 0xe53935], ['Black', 0x212121]].concat(WCOL.map((c, i) => [['Orange', 'Purple', 'Blue', 'Green', 'Yellow', 'Cyan', 'Pink', 'Brown', 'Grey', 'White'][i], c])).map(([n, c]) => `<option value="${c}"${c === w.c ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
  <div class="row"><button class="btn sm" data-wact="del">Delete wire</button></div>`;
  props.hidden = false;
}
props.addEventListener('click', e => {
  const b = e.target.closest('[data-wact]'); if (!b || !selW) return;
  if (b.dataset.wact === 'del'){ S.wires = S.wires.filter(w => w !== selW); selW = null; props.hidden = true; rebuildWires(); save(); }
  if (b.dataset.wact === 'close'){ selectWire(null); }
});
props.addEventListener('change', e => { if (e.target.dataset.wc !== undefined && selW){ selW.c = +e.target.value; rebuildWires(); save(); } });
document.addEventListener('keydown', e => {
  if (!v.offsetParent || e.target.closest('input,textarea,select,[contenteditable]')) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && (selW || selected)){ e.preventDefault(); delSel(); }
  else if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'z' || e.key === 'Z')){ e.preventDefault(); histGo(!e.shiftKey); }
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')){ e.preventDefault(); histGo(false); }
});
$('#arundo').onclick = () => histGo(true);
$('#arredo').onclick = () => histGo(false);
$('#ardel').onclick = () => delSel();
$('#arlogic').onclick = () => { EC.go('circuit'); setTimeout(() => EC.bb2d && EC.bb2d.open(), 60); };
// a part dropped on the breadboard puts its legs in the holes
function snapPart(p){
  const M = meshes.get(p.id); if (!M || !BB.n || !heightAt(p.x, p.z)) return;
  M.g.position.set(p.x, BB.h, p.z); M.g.updateMatrixWorld(true);
  const ks = Object.keys(M.A); if (!ks.length) return;
  const w = new T.Vector3(...M.A[ks[0]]).applyMatrix4(M.g.matrixWorld), h = holeNear(w.x, w.z, 4); if (!h) return;
  p.x += h.x - w.x; p.z += h.z - w.z;
  M.g.position.set(p.x, heightAt(p.x, p.z), p.z); M.g.updateMatrixWorld(true); dirty = true;
}
// a part placed so that one of its legs is in a given hole
function placeAt(p){
  if (!p.at) return;
  const [k, id] = p.at, h = HOLES.get(id); if (!h) return;
  const M = buildPart(Object.assign({}, p, {id: 'thumb', x: 0, z: 0}));
  const a = M.A[k]; if (!a) return;
  const v3 = new T.Vector3(...a).applyAxisAngle(new T.Vector3(0, 1, 0), (p.r || 0) * Math.PI / 2);
  p.x = h.x - v3.x; p.z = h.z - v3.z;
  M.g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
}
// from the pin list to real wires: what the automatic wires did, now as wires you can move
function toManual(quiet){
  if (manual()) return;
  S.bb.wires = 'manual';
  if (!S.wires.length) S.wires = autoWires();
  if (!quiet) EC.toast && EC.toast('Wiring by hand: each connection is now a wire');
  else EC.toast && EC.toast('Wiring by hand now: the connections became wires you can change');
  rebuildAll(); if (selected) select(selected); syncBBPanel();
}
function autoWires(){
  const W = [], occ = new Set(), inH = {}, gnd = ['GND', 'GND2', 'GNDT']; let gi = 0;
  const parts = S.parts.filter(shown);
  for (const p of parts){ const M = meshes.get(p.id); if (!M) continue; for (const k in M.A){ const w = anchorWorld(p, k); const h = BB.n && heightAt(w.x, w.z) ? holeNear(w.x, w.z, .9) : null; if (h){ inH[p.id + ':' + k] = h; occ.add(h.id); } } }
  const freeIn = strip => { const h = HOLEL.find(q => q.strip === strip && !occ.has(q.id)); if (h) occ.add(h.id); return h; };
  const from = (p, k) => { const h = inH[p.id + ':' + k]; const f = h && freeIn(h.strip); return f ? 'bb:' + f.id : 'p:' + p.id + ':' + k; };
  const railNear = (pre, x) => { let best = null, bd = Infinity; for (const q of HOLEL) if (q.id.startsWith(pre) && /^\d/.test(q.id.slice(2)) && !occ.has(q.id)){ const d = Math.abs(q.x - x); if (d < bd){ bd = d; best = q; } } if (best) occ.add(best.id); return best; };
  let railsFed = false;
  const feed = () => { if (railsFed) return; railsFed = true; if (!mcu()) return; const p5 = railNear('bp', -1e9), g5 = railNear('bn', -1e9), t5 = railNear('tp', -1e9), tg = railNear('tn', -1e9); if (!p5 || !g5) return; W.push(['h:5V', 'bb:' + p5.id, 0xe53935], ['h:GND', 'bb:' + g5.id, 0x212121]); const p6 = railNear('bp', -1e9), g6 = railNear('bn', -1e9); if (t5 && p6) W.push(['bb:' + p6.id, 'bb:' + t5.id, 0xe53935]); if (tg && g6) W.push(['bb:' + g6.id, 'bb:' + tg.id, 0x212121]); };
  for (const p of parts){
    const M = meshes.get(p.id); if (!M) continue; const T2 = TYPES[p.t];
    for (const [k] of T2.pins){ const q = p.p[k]; if (!M.A[k] || q < 0 || q > 19) continue; W.push([from(p, k), 'h:' + q, SIGCOL[q % 20]]); }
    for (const [k, wt0] of T2.fixed){
      if (!M.A[k]) continue;
      const wt = p.t === 'button' && p.p.wire === '5v' ? '5V' : wt0;
      if (wt === 'SDA'){ W.push([from(p, k), 'h:18', 0x29b6f6]); continue; }
      if (wt === 'SCL'){ W.push([from(p, k), 'h:19', 0xffee58]); continue; }
      const onB = !!inH[p.id + ':' + k];
      if (onB && BB.rails){
        feed(); const w = anchorWorld(p, k), top = w.z < BB.z;
        const rh = railNear((top ? 't' : 'b') + (wt === 'GND' ? 'n' : 'p'), w.x);
        if (rh){ W.push([from(p, k), 'bb:' + rh.id, wt === 'GND' ? 0x212121 : 0xe53935]); continue; }
      }
      W.push([from(p, k), wt === 'GND' ? 'h:' + gnd[(gi++) % 3] : 'h:5V', wt === 'GND' ? 0x212121 : 0xe53935]);
    }
  }
  return W.map(([a, b, c]) => ({id: 'w' + (wid++), a, b, c}));
}
// nets: every hole strip, rail, Arduino pin and part leg that touch are one node
const PASS = new Set(['resistor']);
const SWITCHED = new Set(['led', 'rgb', 'ledbar', 'motor', 'buzzer', 'relay']);   // loads whose ground may go through a transistor
const hk = k => /^GND/.test(k) ? 'GND' : k === 'SDAT' || k === 'SDA' ? 'h18' : k === 'SCLT' || k === 'SCL' ? 'h19' : /^\d+$/.test(k) ? 'h' + k : k;
function endNode(key){ if (key.startsWith('bb:')){ const h = HOLES.get(key.slice(3)); return h ? 'S:' + h.strip : null; } if (key.startsWith('h:')) return hk(key.slice(2)); return key; }
function buildNets(){
  const par = new Map();
  const f = x => { if (!par.has(x)){ par.set(x, x); return x; } let r = x; while (par.get(r) !== r) r = par.get(r); let y = x; while (par.get(y) !== r){ const n = par.get(y); par.set(y, r); y = n; } return r; };
  const u = (a, b) => { a = f(a); b = f(b); if (a !== b) par.set(a, b); };
  ['GND', '5V', '3V3', 'VIN'].forEach(f); for (let i = 0; i < 20; i++) f('h' + i);
  for (const p of S.parts){
    const M = meshes.get(p.id); if (!M) continue;
    for (const k in M.A){ const key = 'p:' + p.id + ':' + k; f(key); const w = anchorWorld(p, k); if (BB.n && heightAt(w.x, w.z)){ const h = holeNear(w.x, w.z, .9); if (h) u(key, 'S:' + h.strip); } }
  }
  if (!mcu()) for (const k of ['', '2']){ u('S:bp' + k, '5V'); u('S:tp' + k, '5V'); u('S:bn' + k, 'GND'); u('S:tn' + k, 'GND'); }   // the power module feeds every rail
  for (const w of S.wires){ if (!shown(w)) continue; const a = endNode(w.a), b = endNode(w.b); if (a && b && endPos(w.a) && endPos(w.b)) u(a, b); }
  // what is joined by metal alone, before any resistor: a supply joined to ground here is a short circuit
  const hard = new Map(); for (const k of [...par.keys()]) hard.set(k, f(k));
  const h = k => hard.get(k), faults = [], sup = [['5V', '5V'], ['3V3', '3.3V'], ['VIN', 'VIN']].filter(([k]) => mcu() || k === '5V');
  for (const [k, n] of sup) if (h(k) === h('GND')) faults.push(`Short circuit: ${n} is joined to GND. The supply shuts down.`);
  if (mcu() && h('5V') === h('3V3')) faults.push('5V and 3.3V are joined: this damages the 3.3 V regulator.');
  const dead = faults.length > 0 && sup.some(([k]) => h(k) === h('GND')), sens = new Set(); for (let i = 0; i < 20; i++) sens.add(h('h' + i));
  for (const p of S.parts) if (p.t === 'ic' && meshes.get(p.id)) for (const k in meshes.get(p.id).A) if (/^[ab]\d/.test(k)) sens.add(h('p:' + p.id + ':' + k));
  // a resistor joins its two ends, except one from a supply to a pin or a chip input: that one only pulls the level up or down
  const pulls = [], supply = x => x === h('5V') || x === h('3V3') ? 1 : x === h('GND') ? 0 : null;
  for (const p of S.parts){
    const M = meshes.get(p.id); if (!M || !M.A.pin || !M.A.k) continue; const a = 'p:' + p.id + ':pin', b = 'p:' + p.id + ':k', sa = supply(h(a)), sb = supply(h(b));
    if (p.t === 'diode'){ if (sa === 1 && sb === 0) faults.push('A diode is wired straight across the supply (5V to GND): it needs a resistor in series.'); continue; }
    if (p.t === 'npn' && M.A.c && supply(h('p:' + p.id + ':c')) === 1 && sb === 0) faults.push('The transistor has its collector on 5V and its emitter on GND with no load between: switching it on shorts the supply.');
    if (p.t === 'capacitor' && sa === 0 && sb === 1) faults.push('The electrolytic capacitor is the wrong way round: its + leg is on GND.');
    if (!PASS.has(p.t)) continue;
    if (sa !== null && sens.has(h(b)) && sb === null) pulls.push([b, sa]); else if (sb !== null && sens.has(h(a)) && sa === null) pulls.push([a, sb]); else if (sa !== null && sb !== null) continue; else u(a, b);
  }
  const rootPin = new Map(); for (let i = 0; i < 20; i++){ const r = f('h' + i); if (!rootPin.has(r)) rootPin.set(r, i); }
  const cnt = new Map(); for (const x of [...par.keys()]){ if (x.startsWith('S:')) continue; const r = f(x); cnt.set(r, (cnt.get(r) || 0) + 1); }   // a pin alone in its strip is not wired
  NET = {f, rootPin, cnt, vr: [], vi: new Map(), hard: h, faults, dead, pulls, sw: [], dio: new Set()};
}
function vpin(r){ let i = NET.vi.get(r); if (i === undefined){ i = NET.vr.length; NET.vr.push(r); NET.vi.set(r, i); } return 100 + i; }
function applyNets(){
  if (!manual() || !ready){ NET = null; showFaults(); for (const p of S.parts){ p.state.miss = null; for (const [k] of TYPES[p.t].pins) if (p.p[k] >= 100) p.p[k] = -1; } return; }
  faultSeen.clear(); buildNets();
  const f = NET.f, g = f('GND'), v5 = [f('5V'), f('VIN'), f('3V3')];
  for (const p of S.parts){
    const T2 = TYPES[p.t], M = meshes.get(p.id); if (!M) continue;
    if (PASS.has(p.t) || p.t === 'capacitor' || p.t === 'diode' || p.t === 'npn'){ p.state.miss = null; continue; }
    const miss = []; let tr = null;
    for (const [k, w] of T2.fixed){
      if (!M.A[k]) continue;
      const wt = p.t === 'button' && p.p.wire === '5v' ? '5V' : w, r = f('p:' + p.id + ':' + k);
      if (wt === 'GND' && r !== g && SWITCHED.has(p.t)){ tr = S.parts.find(q => q.t === 'npn' && meshes.get(q.id) && f('p:' + q.id + ':c') === r && f('p:' + q.id + ':k') === g) || null; if (tr) continue; }
      const ok = wt === 'GND' ? r === g : wt === '5V' ? v5.includes(r) : wt === 'SDA' ? r === f('h18') : r === f('h19');
      if (!ok) miss.push(`${k.toUpperCase()} → ${wt}`);
    }
    p.state.miss = miss.length ? miss : null;
    for (const [k] of T2.pins){
      if (!M.A[k]){ p.p[k] = -1; continue; }
      const r = f('p:' + p.id + ':' + k);
      if (tr && !miss.length){ const v0 = f('sw:' + p.id + ':' + k); NET.sw.push([v0, r, f('p:' + tr.id + ':pin')]); p.p[k] = vpin(v0); continue; }
      p.p[k] = miss.length ? -1 : NET.rootPin.has(r) ? NET.rootPin.get(r) : NET.cnt.get(r) > 1 ? vpin(r) : -1;
    }
  }
  solveLevels();
}
// what each net carries: 5 V and GND, the Arduino's outputs, switches and buttons, then the chips until nothing changes
function solveLevels(){
  LV = new Map(); EXT = new Map(); if (!NET) return;
  const f = NET.f, on = !!(rt && !rt.done && !rt.error) && !NET.dead;
  const set = (r, x) => { LV.set(r, x); EXT.set(r, x); };
  set(f('GND'), 0);
  if (on){ for (const [k, x] of NET.pulls) set(f(k), x); set(f('5V'), 1); set(f('3V3'), 1); set(f('VIN'), 1); for (let i = 0; i < 20; i++){ const o = rt.pinOut(i); if (o !== null) LV.set(f('h' + i), o); } }
  const key = (p, k) => f('p:' + p.id + ':' + k);
  for (const p of S.parts){
    if (!meshes.get(p.id) || p.state.miss || !on) continue;
    if (p.t === 'switch') set(key(p, 'pin'), p.p.on ? 1 : 0);
    if (p.t === 'button' && p.state.down) set(key(p, 'pin'), p.p.wire === '5v' ? 1 : 0);
    if (p.t === 'ir') set(key(p, 'pin'), p.p.near ? 0 : 1);
    if (p.t === 'pir') set(key(p, 'pin'), p.state.motion ? 1 : 0);
  }
  // chips start from what they gave last time, so a latch made of two NORs keeps its bit
  for (const p of S.parts) if (p.t === 'ic'){ if (!on){ delete p.state.ff; delete p.state.y; } else if (p.state.y && !p.state.miss && meshes.get(p.id)) for (const k in p.state.y) set(key(p, k), p.state.y[k]); }
  for (let pass = 0; pass < 400 && on; pass++){
    let ch = false;
    for (const p of S.parts){
      const M = meshes.get(p.id); if (p.t !== 'ic' || !M || p.state.miss) continue;
      const chip = CHIPS[p.p.chip] || CHIPS['74HC08'];
      if (!chip[1]){
        const lvs = k => { const x = LV.get(key(p, k)); return x == null ? null : x >= .5 ? 1 : 0; };
        for (const n of [1, 2]) ffStep(p, n, lvs, false);
        for (const n of [1, 2, 3, 4]){ const r = key(p, 'y' + n), out = ffOut(p, 'y' + n); (p.state.y = p.state.y || {})['y' + n] = out; if (LV.get(r) !== out){ set(r, out); ch = true; } }
        continue;
      }
      for (let n = 1; n <= 6; n++){
        if (!M.A['y' + n]) continue;
        const lv = k => { const x = LV.get(key(p, k + n)); return x == null ? 0 : x >= .5 ? 1 : 0; };
        const out = chip[1](lv('a'), M.A['b' + n] ? lv('b') : 0), r = key(p, 'y' + n); (p.state.y = p.state.y || {})['y' + n] = out;
        if (LV.get(r) !== out){ set(r, out); ch = true; }
      }
    }
    // a diode passes a high from its anode on, and pulls a floating anode down to a low cathode
    for (const p of S.parts) if (p.t === 'diode' && meshes.get(p.id)){ const a = key(p, 'pin'), k = key(p, 'k'), x = LV.get(a), y = LV.get(k); if (a === k) continue; if (x > 0 && y === undefined || x > 0 && NET.dio.has(k) && y < x){ set(k, x); NET.dio.add(k); ch = true; } else if (x === undefined && y === 0){ set(a, 0); ch = true; } }
    if (ch) continue;
    // everything has settled: flip-flops whose clock just rose load D together, then the gates settle again
    let up = false; const FF = S.parts.filter(p => p.t === 'ic' && meshes.get(p.id) && !p.state.miss && CHIPS[p.p.chip] && !CHIPS[p.p.chip][1]).map(p => [p, {}]);
    FF.forEach(([p, m]) => Object.keys(FFKEY).forEach(k => { const x = LV.get(key(p, FFKEY[k])); m[FFKEY[k]] = x == null ? null : x >= .5 ? 1 : 0; }));
    FF.forEach(([p, m]) => { for (const n of [1, 2]) if (ffStep(p, n, k => m[k], true)) up = true; });
    if (!up) break;
  }
  for (const [v0, src, base] of NET.sw) LV.set(v0, (LV.get(src) || 0) * Math.max(0, LV.get(base) || 0));
  showFaults(on ? liveFaults() : []);
}
// an output pin that fights the supply or another output
function liveFaults(){
  const o = [], by = new Map(), h = NET.hard;
  for (let i = 0; i < 20; i++){
    const x = rt.pinOut(i); if (x === null) continue; const r = h('h' + i);
    if (x > 0 && r === h('GND')) o.push(`Pin ${pinName(i)} is an output set HIGH and is wired straight to GND: too much current, it can burn the pin.`);
    if (x < 1 && r === h('5V')) o.push(`Pin ${pinName(i)} is an output set LOW and is wired straight to 5V: too much current, it can burn the pin.`);
    if (by.has(r) && by.get(r)[1] !== x) o.push(`Pins ${pinName(by.get(r)[0])} and ${pinName(i)} are both outputs, joined together, one HIGH and one LOW: they short each other.`); else by.set(r, [i, x]);
  }
  for (const p of S.parts) if (p.t === 'ic' && p.state.y && !p.state.miss && meshes.get(p.id)) for (const k in p.state.y){ if (!meshes.get(p.id).A[k]) continue; const r = h('p:' + p.id + ':' + k); if (r === h('GND') && p.state.y[k] || r === h('5V') && !p.state.y[k]) o.push(`Output ${k.toUpperCase()} of the ${p.p.chip} is wired straight to ${r === h('GND') ? 'GND' : '5V'}.`); }
  return o;
}
let faultKey = '';
const faultSeen = new Map();
function showFaults(live){
  const now = performance.now(); (live || []).forEach(x => faultSeen.set(x, now)); for (const [x, t] of faultSeen) if (!live || now - t > 1500) faultSeen.delete(x);   // a blinking pin keeps its message
  const L = NET ? NET.faults.concat([...faultSeen.keys()]) : [], k = L.join('|'); if (k === faultKey) return; faultKey = k;
  let b = $('#arfault'); if (!b){ b = document.createElement('div'); b.id = 'arfault'; b.className = 'shint arfault'; b.setAttribute('role', 'alert'); stage.appendChild(b); }
  b.classList.toggle('on', L.length > 0); b.innerHTML = L.slice(0, 3).map(x => `<div>⛔ ${esc(x)}</div>`).join('');
}
const vlevel = q => { if (!NET) return 0; const r = NET.vr[q - 100], x = r == null ? null : LV.get(r); return x == null ? 0 : x; };
const extPin = pin => { if (!NET || pin < 0 || pin > 19) return null; const x = EXT.get(NET.f('h' + pin)); return x == null ? null : x >= .5 ? 1 : 0; };
// what the parts see: pins numbered 100 and up are nets with no Arduino pin
function vrt(r){
  if (!r || !manual()) return r;
  if (!r._vp) r._vp = new Proxy(r, {get(t, k){ if (k === 'pinOut') return q => NET && NET.dead ? 0 : q >= 100 ? vlevel(q) : q < 0 ? null : (t.pinOut(q) ?? extPin(q)); const x = t[k]; return typeof x === 'function' ? x.bind(t) : x; }});
  return r._vp;
}

/* ---------- breadboard panel ---------- */
function openBB(){
  select(null); selW = null;
  props.dataset.kind = 'bb';
  props.innerHTML = `<div class="sph"><b>Breadboard and wires</b><button class="xbtn" data-bact="close" aria-label="Close">×</button></div>
  <label class="sfield"><span>Size</span><select class="inp" data-bo="size">${Object.entries(BBSIZES).map(([k, z]) => `<option value="${k}">${esc(z.name)}</option>`).join('')}</select></label>
  <label class="sfield"><span>Colour</span><select class="inp" data-bo="color">${Object.entries(BBCOLS).map(([k, c]) => `<option value="${k}">${c[0]}</option>`).join('')}</select></label>
  <label class="sfield"><span>Rails cut in the middle</span><select class="inp" data-bo="split"><option value="0">No</option><option value="1">Yes (bridge them)</option></select></label>
  <label class="sfield"><span>Power from</span><select class="inp" data-bo="mcu"><option value="1">The Arduino (5V, GND)</option><option value="0">MB102 module, no Arduino</option></select></label>
  <label class="sfield"><span>Connections</span><select class="inp" data-bo="wires"><option value="auto">Automatic (pin list)</option><option value="manual">My wires (draw)</option></select></label>
  <label class="sfield"><span>Wire look</span><select class="inp" data-bo="style"><option value="arc">Jumper (arched)</option><option value="flat">Flat, in steps</option></select></label>
  <p class="sfix">Press a hole of the breadboard, a pin of the Arduino or a part's pin, and drag to another one to lay a wire. Zoom in when the holes are small. Click a wire to change its colour or delete it.</p>
  <div class="row"><button class="btn sm" data-bact="fromauto">Wires from the pin list</button><button class="btn sm" data-bact="clear">Remove my wires</button></div>
  <p class="sfix" data-bstat></p>`;
  props.hidden = false; syncBBPanel();
}
function syncBBPanel(){
  if (props.hidden || props.dataset.kind !== 'bb') return;
  props.querySelectorAll('[data-bo]').forEach(el => { const k = el.dataset.bo; el.value = k === 'split' ? (S.bb.split ? '1' : '0') : k === 'mcu' ? (mcu() ? '1' : '0') : S.bb[k]; });
  const st = props.querySelector('[data-bstat]'); if (st) st.textContent = manual() ? `${S.wires.length} wire${S.wires.length === 1 ? '' : 's'} drawn.` : 'The wires follow each part\'s pin list.';
}
props.addEventListener('change', e => {
  const el = e.target.closest('[data-bo]'); if (!el) return;
  const k = el.dataset.bo, val = el.value;
  if (k === 'wires'){ if (val === 'manual') toManual(); else { S.bb.wires = 'auto'; rebuildAll(); } }
  else if (k === 'mcu'){ S.bb.mcu = val === '1'; if (!S.bb.mcu && !manual()) toManual(true); if (ready){ buildBB(); rebuildAll(); fitView(); } placeCall(); }
  else { S.bb[k] = k === 'split' ? val === '1' : val; if (k === 'style') rebuildWires(); else if (ready){ setBB(); buildBB(); for (const p of S.parts) snapPart(p); rebuildAll(); if (k === 'size') fitView(); } }
  save(); syncBBPanel();
});
props.addEventListener('click', e => {
  const b = e.target.closest('[data-bact]'); if (!b) return;
  if (b.dataset.bact === 'close'){ props.hidden = true; return; }
  if (b.dataset.bact === 'fromauto'){ if (S.wires.length && !confirm('Replace your wires with wires made from the pin list?')) return; const was = S.bb.wires; S.bb.wires = 'auto'; rebuildAll(); S.wires = autoWires(); S.bb.wires = 'manual'; rebuildAll(); if (was !== 'manual') EC.toast && EC.toast('Wiring by hand now'); }
  if (b.dataset.bact === 'clear'){ if (S.wires.length && !confirm('Remove all the wires you drew?')) return; S.wires = []; rebuildWires(); }
  save(); syncBBPanel();
});
$('#arbb').onclick = () => { if (!props.hidden && props.dataset.kind === 'bb') props.hidden = true; else openBB(); };

/* ---------- step-by-step guide ---------- */
const gel = $('#arguide');
function markGuide(){
  if (halo){ scene.remove(halo); halo.traverse(o => { if (o.geometry) o.geometry.dispose(); }); halo = null; }
  const G = S.guide; if (!G || !G.open || !ready) return;
  const st = G.steps[G.cur]; if (!st) return;
  halo = new T.Group();
  const hm = new T.MeshBasicMaterial({color: 0xffc21a, transparent: true, opacity: .9, depthTest: false});
  const ring = v3 => { const m = new T.Mesh(new T.RingGeometry(1, 1.75, 24), hm); m.rotation.x = -Math.PI / 2; m.position.copy(v3).setY(v3.y + .3); m.renderOrder = 9; halo.add(m); };
  for (const w of S.wires) if (w.step === G.cur){ const a = endPos(w.a), b = endPos(w.b); if (a) ring(a); if (b) ring(b); }
  for (const p of S.parts) if (p.step === G.cur){
    const M = meshes.get(p.id); if (!M) continue;
    for (const k in M.A){ const w = anchorWorld(p, k); if (w) ring(w.setY(BB.h)); }
    const bx = new T.Box3(); M.g.traverse(o => { if (o.isMesh && !o.userData.label) bx.expandByObject(o); });
    const pl = new T.Mesh(new T.PlaneGeometry(bx.max.x - bx.min.x + 4, bx.max.z - bx.min.z + 4), new T.MeshBasicMaterial({color: 0xffc21a, transparent: true, opacity: .25, depthWrite: false}));
    pl.rotation.x = -Math.PI / 2; pl.position.set((bx.min.x + bx.max.x) / 2, heightAt(p.x, p.z) + .2, (bx.min.z + bx.max.z) / 2); halo.add(pl);
  }
  scene.add(halo); dirty = true;
}
// Next and Back bring the camera to the holes of the step
function focusGuide(){
  if (!halo || !halo.children.length) return;
  const bx = new T.Box3(); halo.children.forEach(m => bx.expandByPoint(m.position));
  const span = Math.max(bx.max.x - bx.min.x, bx.max.z - bx.min.z);
  cam.dist = Math.min(900, Math.max(110, span * 1.5 + 60));
  const gp = guidePad(), s2 = gp * cam.dist * Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
  cam.tx = (bx.min.x + bx.max.x) / 2 - Math.cos(cam.yaw) * s2; cam.tz = (bx.min.z + bx.max.z) / 2 + Math.sin(cam.yaw) * s2;
  placeCam(); dirty = true;
}
function showGuide(){
  const G = S.guide;
  if (!G || !G.open){ gel.hidden = true; markGuide(); return; }
  const st = G.steps[G.cur], last = G.steps.length - 1;
  gel.hidden = false;
  gel.innerHTML = `<div class="sgk">${esc(G.title)} · step ${G.cur} of ${last}</div><h4>${esc(st.t)}</h4><div class="sgd">${st.d}</div>
  <div class="sgnav"><button class="btn sm" data-g="prev"${G.cur ? '' : ' disabled'}>Back</button><button class="btn sm pri" data-g="next"${G.cur < last ? '' : ' disabled'}>Next</button>
  <select class="inp" data-g="jump" aria-label="Go to a step">${G.steps.map((x, i) => `<option value="${i}"${i === G.cur ? ' selected' : ''}>${i}. ${esc(x.t)}</option>`).join('')}</select>
  <button class="btn sm" data-g="all">Show all</button><button class="xbtn" data-g="x" aria-label="Close the guide">×</button></div>`;
}
function guideGo(n){
  const G = S.guide; if (!G) return;
  G.cur = Math.max(0, Math.min(G.steps.length - 1, n));
  if (ready){ rebuildAll(); if (G.open) focusGuide(); }
  showGuide(); save(); inputChanged();
}
gel.addEventListener('click', e => {
  const b = e.target.closest('button[data-g]'); if (!b || !S.guide) return;
  const k = b.dataset.g;
  if (k === 'prev') guideGo(S.guide.cur - 1);
  if (k === 'next') guideGo(S.guide.cur + 1);
  if (k === 'all'){ guideGo(S.guide.steps.length - 1); if (ready) fitView(); }
  if (k === 'x'){ S.guide.open = false; if (ready) rebuildAll(); showGuide(); save(); }
});
gel.addEventListener('change', e => { if (e.target.dataset.g === 'jump') guideGo(+e.target.value); });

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
    errLine = 0; errBox.hidden = true;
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
    const live = rt && !rt.error ? vrt(rt) : null;
    if (manual()) solveLevels();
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
  const vis = mcu() && !open && w.z < 1 && x > 0 && x < r.width && y > 0 && y < r.height;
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
  S.code = ex.code; src.value = S.code; errLine = 0; errBox.hidden = true;
  S.parts = ex.parts.map(p => norm(JSON.parse(JSON.stringify(p))));
  S.bb.wires = 'auto'; S.bb.mcu = true; S.wires = []; S.guide = null; showGuide(); if (ready) buildBB();
  select(null);
  if (ready){ rebuildAll(); fitView(); }
  save();
  run();
});
$('#arview').onclick = () => { S.view = S.view === 'top' ? '3d' : 'top'; $('#arview').textContent = S.view === 'top' ? 'Top' : '3D'; if (ready) placeCam(); save(); };
$('#arview').textContent = S.view === 'top' ? 'Top' : '3D';
$('#ardl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([src.value], {type: 'text/plain'})); a.download = 'sketch.ino'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$('#arup').onclick = () => $('#arfile').click();
$('#arfile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { S.code = t; src.value = t; save(); EC.toast && EC.toast('Opened ' + f.name); }); e.target.value = ''; });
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
document.addEventListener('keydown', e => { if (!v.classList.contains('act')) return; if (e.key === 'F5' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))){ e.preventDefault(); run(); } });

showTab('bench');
EC.sim = {
  show(){
    src.start();
    loadScripts().then(() => { if (!ready && !initTried){ initTried = true; init3d(); } else resize(); if (!raf) raf = requestAnimationFrame(tick); dirty = true; })
      .catch(() => { const l = $('#arload'); if (l) l.textContent = 'Could not load the 3D bench (check the connection).'; });
  },
  run, stop, get rt(){ return rt; }, flip(id, on){ const p = S.parts.find(q => q.id === id); if (p){ p.p.on = on; inputChanged(); } }, get project(){ return S; }, examples: EX, types: TYPES, addPart, select, showCode,
  // replace the sketch and the bench, then run (used by the Logic screen)
  load(code, parts){
    stop(); S.code = code; src.value = code; errLine = 0; errBox.hidden = true;
    S.bb.wires = 'auto'; S.bb.mcu = true; S.wires = []; S.guide = null; showGuide(); if (ready) buildBB();
    S.parts = parts.map(q => norm(JSON.parse(JSON.stringify(q)))); select(null);
    const go = () => { rebuildAll(); fitView(); save(); run(); };
    if (ready) go(); else { save(); loadScripts().then(() => { if (!ready && !initTried){ initTried = true; init3d(); } fitView(); run(); }); }
  },
  // a whole project: sketch, parts placed by hole, wires, breadboard and a step-by-step guide (from the Logic screen)
  loadProject(pr){
    stop(); S.code = pr.code; src.value = pr.code; errLine = 0; errBox.hidden = true;
    S.bb = Object.assign({size: 'half', color: 'white', split: false, wires: 'manual', style: 'arc', mcu: true}, pr.bb || {});
    S.guide = pr.guide ? Object.assign({cur: 0, open: true}, JSON.parse(JSON.stringify(pr.guide))) : null;
    S.wires = (pr.wires || []).map(w => Object.assign({id: 'w' + (wid++)}, w));
    S.parts = pr.parts.map(q => norm(JSON.parse(JSON.stringify(q)))); select(null);
    const go = () => { setBB(); buildBB(); S.parts.forEach(placeAt); rebuildAll(); showGuide(); fitView(); save(); run(); placeCall(); };
    if (ready) go(); else loadScripts().then(() => { if (!ready && !initTried){ initTried = true; init3d(); } go(); });
  },
  bbInfo: () => ({n: BB.n, rails: BB.rails, railHas, sizes: Object.keys(BBSIZES)}),
  get nets(){ return NET; }, get faults(){ return NET ? NET.faults.concat([...faultSeen.keys()]) : []; }, get compiler(){ return EC.inoCC; }, level: q => q >= 100 ? vlevel(q) : extPin(q), addWire, guideGo, openBB,
  // how bright the lights of a part are now (for tests)
  look(id){ const M = meshes.get(id), o = []; if (M) M.g.traverse(q => { if (q.material && q.material.emissiveIntensity !== undefined && q.material.emissive && q.material.emissive.getHex() && !o.some(z => z[0] === q.material)) o.push([q.material, q.material.emissiveIntensity]); }); return o.map(z => +z[1].toFixed(3)); },
  holeScreen(id){ const h = HOLES.get(id); if (!h || !ready) return null; const v3 = new T.Vector3(h.x, BB.h, h.z).project(camera), r = renderer.domElement.getBoundingClientRect(); return {x: r.left + (v3.x + 1) / 2 * r.width, y: r.top + (1 - v3.y) / 2 * r.height}; },
  pointScreen(key){ const v0 = ready && endPos(key); if (!v0) return null; const v3 = v0.clone().project(camera), r = renderer.domElement.getBoundingClientRect(); return {x: r.left + (v3.x + 1) / 2 * r.width, y: r.top + (1 - v3.y) / 2 * r.height}; },
  zoomTo(x, z, dist){ cam.tx = x; cam.tz = z; cam.dist = dist; placeCam(); dirty = true; },
  holeXZ(id){ const h = HOLES.get(id); return h ? [h.x, h.z] : null; },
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
histMark();   // the bench as it was opened is the first step of the undo list
})();
