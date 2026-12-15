/* Developer tools engine checks: published check values, round trips, and generated code compiled and run.
   node tests/dev.test.js        (C and Python checks run when gcc / python3 are installed) */
'use strict';
const D = require('../js/devcalc.js');
const E = require('../js/elecsolve.js');
const math = require('../vendor/math.js');
const {execFileSync} = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
let pass = 0, fail = 0;
const ok = (name, c, info = '') => { if (c) pass++; else { fail++; console.log('FAIL', name, info); } };
const eq = (name, a, b) => ok(name, a === b, `got ${a}, want ${b}`);
const near = (name, a, b, tol = 1e-9) => ok(name, Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `got ${a}, want ${b}`);
const has = cmd => { try { execFileSync('which', [cmd], {stdio: 'ignore'}); return true; } catch (e) { return false; } };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jscalc-dev-'));
const ascii = s => [...Buffer.from(s, 'utf8')];

/* ---- programmer calculator ---- */
const P = (s, w = 32, sg = true) => D.progEval(s, w, sg);
eq('0x2A', P('0x2A').u, 42n);
eq('precedence like C', P('1 + 2 * 3 << 1').u, 14n);
eq('& before |', P('1 | 2 & 3').u, 3n);
eq('~0 in 8 bits', P('~0', 8).u, 255n);
eq('signed view', P('~0', 8).s, -1n);
eq('arith shift signed', P('-16 >> 2', 8).s, -4n);
eq('logical shift >>>', P('-16 >>> 2', 8).u, 0x3Cn);
eq('unsigned >> is logical', P('0xF0 >> 4', 8, false).u, 0x0Fn);
eq('C division truncates', P('-7 / 2').s, -3n);
eq('C remainder sign', P('-7 % 2').s, -1n);
eq('rol', P('rol(0x81, 1)', 8).u, 0x03n);
eq('ror', P('ror(0x01, 1)', 8).u, 0x80n);
eq('popcnt', P('popcnt(0xF0F0)', 16).u, 8n);
eq('clz', P('clz(1)', 32).u, 31n);
eq('ctz', P('ctz(0x80)', 32).u, 7n);
eq('bswap', P('bswap(0x11223344)', 32).u, 0x44332211n);
eq('rev', P('rev(0b0001)', 8).u, 0x80n);
eq('words', P('0x0F and not 0x03', 8).u, 0x0Cn);
eq('char literal', P("'A' + 1", 8).u, 66n);
eq('64-bit', P('0xFFFFFFFFFFFFFFFF + 1', 64).u, 0n);
ok('overflow flagged', P('127 + 1', 8).ovf && !P('126 + 1', 8).ovf);
ok('literal too wide flagged', P('0x1FF', 8).over);
eq('power', P('2 ** 10').u, 1024n);
eq('set/clr/tog', P('tog(clr(set(0, 3), 0), 1)', 8).u, 10n);
let threw = false; try { P('1 / 0'); } catch (e) { threw = /zero/.test(e.message); } ok('division by zero', threw);
const fm = D.progFormat(0x1234n, 16);
eq('hex format', fm.hex, '1234'); eq('bin grouped', fm.bing, '0001 0010 0011 0100'); eq('LE bytes', fm.bytesLE.join(','), '52,18');

/* ---- IEEE 754 ---- */
eq('0.1 float bits', D.ieee('0.1', 32).hex, '3DCCCCCD');
eq('0.1 double bits', D.ieee('0.1', 64).hex, '3FB999999999999A');
eq('pi float', D.ieee('3.14159265', 32).hex, '40490FDB');
eq('1 half', D.ieee('1', 16).hex, '3C00');
eq('-2 half', D.ieee('-2', 16).hex, 'C000');
eq('65504 half max', D.ieee('65504', 16).hex, '7BFF');
eq('half overflow -> inf', D.ieee('70000', 16).hex, '7C00');
eq('half min subnormal', D.ieee('5.960464477539063e-8', 16).hex, '0001');
eq('half 0.1', D.ieee('0.1', 16).hex, '2E66');
eq('exact 0.1f', D.ieee('0.1', 32).exact, '0.100000001490116119384765625');
eq('exact 0.1 double', D.ieee('0.1', 64).exact, '0.1000000000000000055511151231257827021181583404541015625');
near('0.1f error', D.ieee('0.1', 32).err, 1.490116119384765625e-9, 1e-12);
eq('class subnormal', D.ieee('1e-40', 32).cls, 'subnormal');
eq('class inf', D.ieee('inf', 32).cls, 'infinity');
eq('class NaN', D.ieee('nan', 32).cls, 'NaN');
eq('from hex bits', D.ieee('0x3F800000', 32).stored, 1);
eq('next after 1f', D.ieee('1', 32).next, 1 + 2 ** -23);
eq('prev before 1f', D.ieee('1', 32).prev, 1 - 2 ** -24);
eq('float ulp at 1', D.ieee('1', 32).ulp, 2 ** -23);
eq('exponent of 6.5', D.ieee('6.5', 32).exp, 2);
for (let k = 0; k < 2000; k++){ // half round trip against an independent rounding of the double
  const x = (Math.random() - 0.5) * 2 ** (Math.random() * 40 - 25);
  const h = D.f16FromNumber(x), y = D.f16ToNumber(h);
  // y must be one of the two halves around x, and the nearer one
  if (!isFinite(y)) { ok('half finite', Math.abs(x) >= 65520, x); continue; }
  const up = D.f16ToNumber(x >= 0 ? (y >= x ? h : h + 1) : (y <= x ? h : h + 1));
  ok('half nearest', Math.abs(y - x) <= Math.abs(up - x) + 1e-300, `${x} -> ${y}`);
}
const q = D.qfmt(0.5, 0, 15); eq('Q15 0.5', q.hex, '4000');
eq('Q15 -1', D.qfmt(-1, 0, 15).hex, '8000');
ok('Q15 saturates at 1', D.qfmt(1, 0, 15).sat && D.qfmt(1, 0, 15).hex === '7FFF');
eq('Q8.8 1.5', D.qfmt(1.5, 7, 8).hex, '0180');
near('Q back', D.qFromRaw('0x4000', 0, 15).value, 0.5);
eq('UQ0.8 255', D.qfmt(0.99609375, 0, 8, false).hex, 'FF');

/* ---- encodings ---- */
eq('base64', D.b64encode(ascii('Many hands make light work.')), 'TWFueSBoYW5kcyBtYWtlIGxpZ2h0IHdvcmsu');
eq('base64 pad', D.b64encode(ascii('ab')), 'YWI=');
eq('base64url', D.b64encode([0xfb, 0xff], true), '-_8');
eq('base64 decode utf-8', D.fromUtf8(D.b64decode(D.b64encode(D.utf8('مرحبا Ω µ 😀')))), 'مرحبا Ω µ 😀');
for (let k = 0; k < 200; k++){ const b = Array.from({length: k % 37}, () => Math.random() * 256 | 0); eq('b64 round trip', D.bytesToHex(D.b64decode(D.b64encode(b))), D.bytesToHex(b)); eq('b64 node', D.b64encode(b), Buffer.from(b).toString('base64')); }
eq('hex parse', D.bytesToHex(D.hexToBytes('0x01, 0x03 00-0A')), '01 03 00 0A');
eq('utf8 bytes', D.bytesToHex(D.utf8('€')), 'E2 82 AC');
eq('codepoint', D.codepoints('😀')[0].u, 'U+1F600');
eq('utf16 pair', D.codepoints('😀')[0].utf16, 'D83D DE00');
eq('html escape', D.htmlEscape('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
eq('html unescape', D.htmlUnescape('&lt;&#65;&#x42;&amp;&Omega;&ohm;'), '<AB&&Omega;Ω');
ok('hexdump line', D.hexdump(ascii('Hello')).startsWith('00000000  48 65 6C 6C 6F'));
eq('ascii name', D.asciiName(10), 'LF');

/* ---- checksums: catalogue check values on "123456789" ---- */
const C9 = ascii('123456789');
D.CRCS.forEach(c => eq(c.name, D.crc(C9, c), c.check));
eq('Modbus frame CRC', D.crc([0x01, 0x03, 0x00, 0x00, 0x00, 0x0A], D.CRCS.find(c => c.name === 'CRC-16/MODBUS')), 0xCDC5);
eq('adler32', D.adler32(C9), 0x091E01DE);
eq('adler32 Wikipedia', D.adler32(ascii('Wikipedia')), 0x11E60398);
eq('fletcher16', D.fletcher16(ascii('abcde')), 0xC8F0);
eq('internet checksum RFC 1071', D.inet16([0x00, 0x01, 0xf2, 0x03, 0xf4, 0xf5, 0xf6, 0xf7]), 0x220d);
eq('LRC', D.lrc([0x01, 0x03, 0x00, 0x00, 0x00, 0x0A]), 0xF2);
eq('md5 empty', D.md5([]), 'd41d8cd98f00b204e9800998ecf8427e');
eq('md5 abc', D.md5(ascii('abc')), '900150983cd24fb0d6963f7d28e17f72');
eq('sha1 abc', D.sha1(ascii('abc')), 'a9993e364706816aba3e25717850c26c9cd0d89d');
eq('sha256 empty', D.sha256([]), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
eq('sha256 abc', D.sha256(ascii('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
const crypto = require('crypto');
for (let k = 0; k < 120; k++){ // against Node's crypto on random lengths around the 55/56/64 padding edges
  const b = Array.from({length: [0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 1000][k % 11] + (k / 11 | 0)}, () => Math.random() * 256 | 0), buf = Buffer.from(b);
  eq('md5 rnd', D.md5(b), crypto.createHash('md5').update(buf).digest('hex'));
  eq('sha1 rnd', D.sha1(b), crypto.createHash('sha1').update(buf).digest('hex'));
  eq('sha256 rnd', D.sha256(b), crypto.createHash('sha256').update(buf).digest('hex'));
}

/* ---- embedded ---- */
const a = D.adc({bits: 10, vref: 5, vin: 2.5}); eq('ADC 2.5 V of 5 V, 10 bit', a.code, 512); near('ADC LSB', a.lsb, 5 / 1024);
eq('ADC clips', D.adc({bits: 12, vref: 3.3, vin: 4}).code, 4095);
near('DAC', D.adc({bits: 8, vref: 5, code: 128}).vout, 2.5);
const dv = D.divider({vin: 12, vadc: 3.3, series: 'E24', zmax: 10e3});
ok('divider within range', dv.vo <= 3.3 + 1e-9 && dv.vo > 3.1, JSON.stringify(dv));
ok('divider impedance', dv.z <= 10e3);
ok('divider uses E24', D.E24.some(v => Math.abs(dv.r1 / 10 ** Math.floor(Math.log10(dv.r1)) - v) < 1e-9));
const t1 = D.timer({fclk: 16e6, f: 1000, kind: 'avr1', duty: 0.25});
ok('AVR Timer1 1 kHz exact', t1.err === 0 && t1.N * (t1.top + 1) === 16000, JSON.stringify(t1));
eq('AVR duty OCR', t1.cmp + 1, (t1.top + 1) / 4);
const ts = D.timer({fclk: 72e6, f: 20e3, kind: 'stm16', duty: 0.5});
eq('STM32 20 kHz PSC', ts.psc, 0); eq('STM32 20 kHz ARR', ts.top, 3599); eq('STM32 CCR', ts.cmp, 1800);
const tc = D.timer({fclk: 72e6, f: 20e3, kind: 'stm16', mode: 'center'}); near('center-aligned', tc.fa, 20e3);
const tlow = D.timer({fclk: 72e6, f: 1, kind: 'stm16'}); near('STM32 1 Hz', tlow.fa, 1, 1e-9);
ok('STM32 1 Hz registers fit', tlow.psc <= 65535 && tlow.top <= 65535);
const t8 = D.timer({fclk: 16e6, f: 100, kind: 'avr0'}); ok('8-bit timer error small', Math.abs(t8.err) < 0.03, JSON.stringify(t8));
let low = ''; try { D.timer({fclk: 16e6, f: 50, kind: 'avr0'}); } catch (e) { low = e.message; } ok('too-low frequency explained', /too low.*61\.03/.test(low), low);
const tp = D.timer({fclk: 20e6, f: 19.53125e3, kind: 'pic'}); ok('PIC 19.53 kHz', tp.top === 255 && tp.N === 1 && Math.abs(tp.err) < 1e-9, JSON.stringify(tp));
const u = D.uart({fclk: 16e6, baud: 9600, kind: 'avr'}); eq('UBRR 9600 @16MHz', u.rows[0].reg, 'UBRR0 = 103'); near('UART err', u.rows[0].err, 0.0016, 1e-3);
const u2 = D.uart({fclk: 16e6, baud: 115200, kind: 'avr'}); eq('U2X better at 115200', u2.best.name, 'U2X0 = 1');
const u3 = D.uart({fclk: 72e6, baud: 115200, kind: 'stm32'}); eq('STM32 BRR', u3.rows[0].reg.split('  ')[0], 'USARTx->BRR = 0x271');
const u4 = D.uart({fclk: 11.0592e6, baud: 9600, kind: '8051'}); ok('8051 TH1 FD', u4.rows[0].reg.startsWith('TH1 = 0xFD') && Math.abs(u4.rows[0].err) < 1e-9, u4.rows[0].reg);
const l = D.led({vs: 5, vf: 2, i: 0.02}); near('LED R', l.R, 150); eq('LED E24', l.Rs, 150);
const l2 = D.led({vs: 12, vf: 3.1, i: 0.015, n: 3}); ok('LED series up', l2.Rs >= l2.R && l2.ia <= 0.015);
const i = D.i2c({vdd: 3.3, cb: 200e-12, mode: 'fast'}); near('I2C Rmin', i.rmin, 966.6666666666667); near('I2C Rmax', i.rmax, 1770.329, 1e-5);
ok('I2C pick in range', i.pick >= i.rmin && i.pick <= i.rmax);
eq('nearest E12 up', D.nearestE(4.8e3, 'E12', 1), 5600);
eq('nearest E96', D.nearestE(10.1e3, 'E96'), 10200);

/* ---- expression -> code ---- */
const X = (s, L) => D.exprCode(math, [{expr: s}], L).code;
ok('python power', /x\*\*2/.test(X('x^2 + 1', 'python')));
ok('c pow', /pow\(x, 2\.0\)/.test(X('x^2 + 1', 'c')));
ok('matlab elementwise', /x\.\^2/.test(X('x^2 + 1', 'matlab')));
ok('js -(x**2)', /-\(x\*\*2\)/.test(X('-x^2', 'javascript')));
ok('ln -> log', /math\.log\(x\)/.test(X('ln(x)', 'python')));
ok('f(t) name', /def f\(t\)/.test(X('f(t) = t^2', 'python')));
ok('two variables', /def f\(x, y\)/.test(X('x*y + y', 'python')));
let jsBad = false; try { new Function(X('sin(x)^2 - 2^-x / (1 + x)', 'javascript')); } catch (e) { jsBad = e.message; } ok('generated JS parses', !jsBad, jsBad);
// numeric agreement of generated JavaScript with math.js on random expressions
const EX = ['sin(x)^2 + cos(x)^2', 'x^3 - 6x^2 + 11x - 6', 'exp(-x/2) * cos(3x)', 'sqrt(x^2 + 1) / (1 + abs(x))', '2^-x - x/3', 'log(x^2 + 2) - log10(x^2 + 3)', 'tan(x/4) + atan(x)', 'sinh(x/3) - cosh(x/5)', '(x - 1)^2 / (x + 5)', '-x^2 + 3x - 2', 'x^(1/3)', 'nthRoot(x^2 + 8, 3)', 'sec(x/3) + 1', 'max(x, 1) - min(x, -1)', 'mod(x^2, 3)', '3!', 'pi*x - e'];
EX.forEach(s => {
  const code = X(s, 'javascript').replace(/^for .*$/m, '');
  const f = new Function(code + '\nreturn f;')();
  const ref = math.compile(s);
  [0.3, 1.7, 2.2].forEach(x => { const want = ref.evaluate({x}); if (typeof want === 'number' && isFinite(want)) near(`JS ${s} @${x}`, f(x), want, 1e-9); });
});
// compile and run C and Python, compare with math.js
if (has('gcc')) EX.forEach((s, k) => {
  const src = path.join(TMP, `f${k}.c`), bin = path.join(TMP, `f${k}`);
  fs.writeFileSync(src, X(s, 'c'));
  try { execFileSync('gcc', ['-std=c99', '-Wall', '-Werror', '-o', bin, src, '-lm'], {stdio: 'pipe'}); } catch (e) { ok(`C compiles: ${s}`, false, String(e.stderr)); return; }
  const lines = execFileSync(bin).toString().trim().split('\n');
  lines.forEach(L => { const [x, y] = L.split(' ').map(Number); const want = math.evaluate(s, {x}); if (typeof want === 'number' && isFinite(want)) near(`C ${s} @${x}`, y, want, 1e-9); });
});
else console.log('(gcc not found: C checks skipped)');
if (has('python3')) EX.forEach((s, k) => {
  const src = path.join(TMP, `f${k}.py`); fs.writeFileSync(src, X(s, 'python'));
  let out; try { out = execFileSync('python3', ['-I', src], {stdio: 'pipe'}).toString().trim(); } catch (e) { ok(`Python runs: ${s}`, false, String(e.stderr).slice(-300)); return; }
  out.split('\n').forEach(L => { const [x, y] = L.split(' ').map(Number); const want = math.evaluate(s, {x}); if (typeof want === 'number' && isFinite(want)) near(`Py ${s} @${x}`, y, want, 1e-9); });
});
else console.log('(python3 not found: Python checks skipped)');
// equations: Newton in C / Python / JS finds the root our solver finds
[['x^3 - 6x^2 + 11x - 6 = 0', 3.2, 3], ['cos(x) = x', 1, 0.7390851332151607], ['exp(x) = 3', 1, Math.log(3)], ['x^2 = 2', 1, Math.SQRT2]].forEach(([s, x0, root]) => {
  const js = D.exprCode(math, [{expr: s}], 'javascript', {x0}).code.replace(/console\.log[^\n]*/, 'return r;');
  near(`JS Newton ${s}`, new Function(js)(), root, 1e-9);
  if (has('gcc')){ const src = path.join(TMP, 'n.c'), bin = path.join(TMP, 'n'); fs.writeFileSync(src, D.exprCode(math, [{expr: s}], 'c', {x0}).code); execFileSync('gcc', ['-std=c99', '-Wall', '-Werror', '-o', bin, src, '-lm']); near(`C Newton ${s}`, +execFileSync(bin).toString().match(/= (\S+)/)[1], root, 1e-9); }
  if (has('python3')){ const src = path.join(TMP, 'n.py'); fs.writeFileSync(src, D.exprCode(math, [{expr: s}], 'python', {x0}).code); near(`Py Newton ${s}`, +execFileSync('python3', ['-I', src]).toString().match(/= (\S+)/)[1], root, 1e-9); }
});

/* ---- logic -> Verilog / VHDL / C (C compiled and checked against a direct simulation) ---- */
const FN = {NOT: a => a ^ 1, AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b, NAND: (a, b) => (a & b) ^ 1, NOR: (a, b) => (a | b) ^ 1, XNOR: (a, b) => (a ^ b) ^ 1};
const TYPES = Object.keys(FN);
function randNet(seed){
  let s = seed; const r = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const nIn = 1 + Math.floor(r() * 4), ins = ['A', 'B', 'C', 'D'].slice(0, nIn), ids = ins.map((_, i) => i + 1);
  const gates = [], pool = [...ids]; let id = 10;
  const ng = 1 + Math.floor(r() * 7);
  for (let k = 0; k < ng; k++){ const t = TYPES[Math.floor(r() * TYPES.length)]; const g = {id: id++, t, a: pool[Math.floor(r() * pool.length)], b: t === 'NOT' ? null : (r() < 0.08 ? null : pool[Math.floor(r() * pool.length)])}; gates.push(g); pool.push(g.id); }
  const outs = [{lab: 'Y', src: gates[gates.length - 1].id}, {lab: 'Z', src: pool[Math.floor(r() * pool.length)]}];
  return {ins, inIds: ids, outs, gates};
}
function simNet(net, m){
  const V = {}; const n = net.ins.length; net.inIds.forEach((id, i) => V[id] = (m >> (n - 1 - i)) & 1);
  for (let pass = 0; pass < 20; pass++) net.gates.forEach(g => { const a = g.a != null ? V[g.a] | 0 : 0, b = g.b != null ? V[g.b] | 0 : 0; V[g.id] = g.t === 'NOT' ? FN.NOT(a) : FN[g.t](a, b); });
  return net.outs.map(o => o.src != null ? V[o.src] | 0 : 0);
}
globalThis.EC = globalThis.EC || {}; require('../js/logic.js'); const L = globalThis.EC.logic;
for (let k = 0; k < 40; k++){
  const net = randNet(k + 7), n = net.ins.length;
  const want = []; for (let m = 0; m < (1 << n); m++) want.push([...[...Array(n)].map((_, i) => (m >> (n - 1 - i)) & 1), ...simNet(net, m)].join(' '));
  const ones = net.outs.map((o, j) => { const r = []; for (let m = 0; m < (1 << n); m++) if (simNet(net, m)[j]) r.push(m); return r; });
  const mins = ones.map(on => L.minimize(n, on, []));
  ['gates', 'min'].forEach(style => {
    const v = D.logicCode(net, 'verilog', style, mins), h = D.logicCode(net, 'vhdl', style, mins), c = D.logicCode(net, 'c', style, mins);
    ok('verilog module', /module circuit \(/.test(v) && /endmodule/.test(v) && /module circuit_tb/.test(v));
    ok('vhdl entity', /entity circuit is/.test(h) && /architecture rtl of circuit is/.test(h));
    if (has('gcc')){
      const src = path.join(TMP, `l${k}${style}.c`), bin = path.join(TMP, `l${k}${style}`); fs.writeFileSync(src, c);
      try { execFileSync('gcc', ['-std=c99', '-Wall', '-Werror', '-Wno-unused-variable', '-o', bin, src], {stdio: 'pipe'}); } catch (e) { ok(`logic C compiles ${k} ${style}`, false, String(e.stderr) + c); return; }
      const got = execFileSync(bin).toString().trim().split('\n').slice(1);
      eq(`logic C truth table ${k} ${style}`, got.join('|'), want.join('|'));
    }
  });
}
// Verilog and VHDL through real tools when installed: the Verilog testbench must print the same truth table
const hdlTools = {iverilog: has('iverilog') && has('vvp'), ghdl: has('ghdl')};
for (let k = 0; k < (hdlTools.iverilog || hdlTools.ghdl ? 25 : 0); k++){
  const net = randNet(k + 101), n = net.ins.length;
  const want = []; for (let m = 0; m < (1 << n); m++) want.push([...[...Array(n)].map((_, i) => (m >> (n - 1 - i)) & 1), ...simNet(net, m)].join(' '));
  const mins = net.outs.map((o, j) => { const r = []; for (let m = 0; m < (1 << n); m++) if (simNet(net, m)[j]) r.push(m); return L.minimize(n, r, []); });
  ['gates', 'min'].forEach(style => {
    if (hdlTools.iverilog){
      const f = path.join(TMP, `v${k}${style}.v`), o = path.join(TMP, `v${k}${style}.vvp`); fs.writeFileSync(f, D.logicCode(net, 'verilog', style, mins));
      try { execFileSync('iverilog', ['-g2005', '-s', 'circuit_tb', '-o', o, f], {stdio: 'pipe'}); const got = execFileSync('vvp', ['-n', o]).toString().trim().split('\n').filter(l => /^[01 ]+$/.test(l));
        eq(`verilog truth table ${k} ${style}`, got.join('|'), want.join('|')); } catch (e) { ok(`verilog ${k} ${style}`, false, String(e.stderr || e)); }
    }
    if (hdlTools.ghdl){
      const dir = fs.mkdtempSync(path.join(TMP, 'g')), f = path.join(dir, 'c.vhd'); fs.writeFileSync(f, D.logicCode(net, 'vhdl', style, mins));
      try { execFileSync('ghdl', ['-a', '--std=93', '--workdir=' + dir, f], {stdio: 'pipe', cwd: dir}); execFileSync('ghdl', ['-e', '--std=93', '--workdir=' + dir, 'circuit'], {stdio: 'pipe', cwd: dir}); ok('vhdl elaborates', true); }
      catch (e) { ok(`vhdl ${k} ${style}`, false, String(e.stderr || e)); }
    }
  });
}
if (!hdlTools.iverilog) console.log('(iverilog not found: Verilog simulation skipped)');
if (!hdlTools.ghdl) console.log('(ghdl not found: VHDL analysis skipped)');
eq('identifier clean-up', D.idents(['in', 'A b', '1x', 'a', 'A']).join(','), 'in_s,A_b,s_1x,a,A_2');

/* ---- SPICE netlist from a drawing ---- */
const draw = {parts: [{id: 1, t: 'V', x: 0, y: 80, rot: 0, val: '10', lab: 'V1'}, {id: 2, t: 'R', x: 80, y: 40, rot: 1, val: '2k', lab: 'R1'}, {id: 3, t: 'R', x: 160, y: 80, rot: 0, val: '3k', lab: 'R2'}, {id: 4, t: 'GND', x: 80, y: 160, lab: ''}],
  wires: []};
// connect the pins with wires (V1: (0,40)-(0,120); R1 rot 1: (40,40)-(120,40)? use the solver's own pins)
const pins = draw.parts.map(E.pinsOf);
const W = (a, b) => draw.wires.push({id: 100 + draw.wires.length, a, b});
W(pins[0][0], pins[1][0]); W(pins[1][1], pins[2][0]); W(pins[2][1], pins[0][1]); W(pins[0][1], pins[3][0]);
const sp = D.spice(draw, E, {title: 'divider'});
ok('spice has R1', /^R1 \S+ \S+ 2k$/m.test(sp.text), sp.text);
ok('spice V1 DC 10', /^V1 \S+ 0 DC 10$/m.test(sp.text) || /^V1 \S+ \S+ DC 10$/m.test(sp.text), sp.text);
ok('spice ground is 0', / 0( |$)/m.test(sp.text) && /\.op/.test(sp.text) && /\.end\s*$/.test(sp.text));
eq('fmtSpice', [4700, 1e6, 2.2e-6, 0.001, 15].map(D.fmtSpice).join(','), '4.7k,1Meg,2.2u,1m,15');
// random grid circuits (R, V, I and the four dependent sources): every resistor voltage in ngspice = JScalc's MNA
function grid(cols, rows, kinds){
  const parts = [], wires = []; let id = 1; const G = 160;
  const edge = (x1, y1, x2, y2, t, val) => {
    const h = y1 === y2, p = {id: id++, t, x: (x1 + x2) / 2, y: (y1 + y2) / 2, rot: h ? 1 : 0, lab: t + id, val: String(val)}; parts.push(p);
    if (typeof val === 'object'){ p.val = ''; p.k = String(val.k); p.ctl = val.ctl; }
    const [a, b] = E.pinsOf(p), dd = q => Math.hypot(q.x - x1, q.y - y1), [n1, n2] = dd(a) < dd(b) ? [a, b] : [b, a];
    wires.push({id: id++, a: {x: x1, y: y1}, b: n1, vf: !h}, {id: id++, a: n2, b: {x: x2, y: y2}, vf: !h});
    return p;
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++){ if (i + 1 < cols) kinds(edge, i * G, j * G, (i + 1) * G, j * G); if (j + 1 < rows) kinds(edge, i * G, j * G, i * G, (j + 1) * G); }
  parts.push({id: id++, t: 'GND', x: 0, y: (rows - 1) * G, rot: 0, lab: '', val: ''});
  return {parts, wires};
}
if (has('ngspice')){
  let sd = 777; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647; let done = 0;
  for (let t = 0; t < 120 && done < 60; t++){
    let nv = 0, ni = 0, nd = 0; const rl = [];
    const C = grid(2 + (t % 3), 2 + ((t >> 2) % 2), (edge, x1, y1, x2, y2) => { const u = r();
      if (t % 2 && rl.length && !nd && u < 0.3){ nd++; edge(x1, y1, x2, y2, 'EHGF'[Math.floor(r() * 4)], {k: [0.5, 2, -1, 3][Math.floor(r() * 4)], ctl: rl[Math.floor(r() * rl.length)]}); }
      else if (u < 0.12 && nv < 2){ nv++; edge(x1, y1, x2, y2, 'V', Math.round(r() * 40 - 10)); }
      else if (u < 0.2 && ni < 2){ ni++; edge(x1, y1, x2, y2, 'I', Math.round(r() * 8 - 4) || 1); }
      else rl.push(edge(x1, y1, x2, y2, 'R', [1, 2, 3, 4.7, 5, 10, 22][Math.floor(r() * 7)] + 'k').lab); });
    const N = E.build(C); if (N.msgs.length) continue; const R = E.mna(N); if (!R) continue;
    const sp = D.spice(C, E, {control: true}), f = path.join(TMP, `g${t}.cir`); fs.writeFileSync(f, sp.text);
    let out; try { out = execFileSync('ngspice', ['-b', f], {stdio: 'pipe'}).toString(); } catch (e) { ok(`ngspice #${t}`, false, String(e.stdout) + sp.text); continue; }
    const V = {0: 0}; out.split('\n').forEach(l => { const m = l.match(/^\s*([a-z0-9_]+)\s+=\s+([-+0-9.e]+)\s*$/i); if (m) V[m[1].toLowerCase()] = +m[2]; });
    sp.text.split('\n').filter(l => /^R\S* /.test(l)).forEach(l => { const [nm, a, b] = l.split(/\s+/); const e = N.el.find(q => q.t === 'R' && (nm === q.lab || nm === 'R_' + q.lab));
      if (!e || V[a.toLowerCase()] == null || V[b.toLowerCase()] == null) return; // resistors split by a current sense: compare the whole branch below
      const scale = Math.max(1, ...R.v.map(Math.abs)); ok(`ngspice #${t} v(${e.lab})`, Math.abs(V[a.toLowerCase()] - V[b.toLowerCase()] - R.Vd[e.id]) <= 1e-7 * scale, `${V[a.toLowerCase()] - V[b.toLowerCase()]} vs ${R.Vd[e.id]}`); });
    N.el.filter(e => e.t === 'R' && sp.text.includes('V_SENSE_' + e.lab)).forEach(e => { const i = V[('V_SENSE_' + e.lab + '#branch').toLowerCase()]; if (i != null) near(`ngspice #${t} i(${e.lab})`, i, R.I[e.id], 1e-6); });
    done++;
  }
  ok('ngspice compared enough circuits', done >= 40, done);
  // devices: ngspice's exponential models land near JScalc's constant-drop answers
  const dev = {parts: [{id: 1, t: 'V', x: 0, y: 40, rot: 0, val: '12', lab: 'Vcc'}, {id: 2, t: 'GND', x: 0, y: 80, lab: ''}, {id: 3, t: 'R', x: 40, y: 0, rot: 3, val: '1k', lab: 'R1'}, {id: 4, t: 'D', x: 120, y: 40, rot: 0, val: '', lab: 'D1', vf: '0.7'}], wires: [{id: 9, a: {x: 80, y: 0}, b: {x: 120, y: 0}}, {id: 10, a: {x: 0, y: 80}, b: {x: 120, y: 80}}]};
  const sd2 = D.spice(dev, E, {control: true}), f2 = path.join(TMP, 'd.cir'); fs.writeFileSync(f2, sd2.text);
  const o2 = execFileSync('ngspice', ['-b', f2], {stdio: 'pipe'}).toString(); const ib = o2.match(/vcc#branch\s+=\s+([-+0-9.e]+)/i);
  ok('ngspice diode current ≈ (12 − 0.7)/1k', ib && Math.abs(-ib[1] - 11.3e-3) < 0.4e-3, o2.slice(-400));
} else console.log('(ngspice not found: netlist simulation skipped)');

fs.rmSync(TMP, {recursive: true, force: true});
console.log(`${pass}/${pass + fail} developer-tools checks passed`);
process.exit(fail ? 1 : 0);
