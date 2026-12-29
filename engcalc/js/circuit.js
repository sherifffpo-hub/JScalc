/* Circuit app: touch logic-circuit editor with live simulation, truth table, timing diagram and minimised Boolean expressions.
   Parts: gates (2–4 inputs), buffer, constants, clock, MUX / DEMUX, decoders, encoders, 7-segment decoder and displays,
   half / full / 4-bit adders, 4-bit comparator, SR / D latches, D / JK / T / SR flip-flops, 4-bit register, shift register and counter. */
(function(){
'use strict';
const {$, esc} = EC;
const G = 20;
// ---------- part catalogue ----------
const seq = (p, n, down) => Array.from({length: n}, (_, i) => p + (down ? n - 1 - i : i));
const num = (I, a, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + (I[a + i] ? 1 : 0); return v; };
const bits = (v, n) => Array.from({length: n}, (_, i) => (v >> (n - 1 - i)) & 1);
const hot = (k, n, on = 1) => Array.from({length: n}, (_, i) => (on && i === k) ? 1 : 0);
// 7-segment patterns a..g for 0–F
const SEGP = [0x7E, 0x30, 0x6D, 0x79, 0x33, 0x5B, 0x5F, 0x70, 0x7F, 0x7B, 0x77, 0x1F, 0x4E, 0x3D, 0x4F, 0x47];
const segs = d => bits(SEGP[d & 15], 7);
const prio = (I, n) => { for (let i = n - 1; i >= 0; i--) if (I[i]) return i; return -1; };
const QQ = s => [s[0] | 0, s[0] ? 0 : 1];
const DEF = {
  IN: {cat: 'gates', kind: 'io', w: 60, ins: [], outs: ['']},
  OUT: {cat: 'gates', kind: 'io', w: 40, ins: [''], outs: []},
  NOT: {cat: 'gates', kind: 'gate', ins: ['A'], outs: [''], f: I => [I[0] ^ 1]},
  BUF: {cat: 'gates', kind: 'gate', ins: ['A'], outs: [''], f: I => [I[0] | 0], tip: 'Buffer: Y = A'},
  AND: {cat: 'gates', kind: 'gate', gate: 1, f: I => [I.every(b => b) ? 1 : 0]},
  OR: {cat: 'gates', kind: 'gate', gate: 1, f: I => [I.some(b => b) ? 1 : 0]},
  XOR: {cat: 'gates', kind: 'gate', gate: 1, f: I => [I.reduce((s, b) => s ^ b, 0)]},
  NAND: {cat: 'gates', kind: 'gate', gate: 1, f: I => [I.every(b => b) ? 0 : 1]},
  NOR: {cat: 'gates', kind: 'gate', gate: 1, f: I => [I.some(b => b) ? 0 : 1]},
  XNOR: {cat: 'gates', kind: 'gate', gate: 1, f: I => [I.reduce((s, b) => s ^ b, 0) ^ 1]},
  CLK: {cat: 'io', kind: 'io', w: 60, ins: [], outs: [''], tip: 'Clock: tap it for one edge, or press ▶ Clock to let it run'},
  C0: {cat: 'io', kind: 'io', w: 40, ins: [], outs: [''], f: () => [0], lab: '0', tip: 'Constant 0 (ground)'},
  C1: {cat: 'io', kind: 'io', w: 40, ins: [], outs: [''], f: () => [1], lab: '1', tip: 'Constant 1 (Vcc)'},
  SEG7: {cat: 'io', kind: 'disp', w: 90, ins: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], outs: [], title: '7-SEG', lab: '7SEG', tip: '7-segment display, one input per segment'},
  HEX: {cat: 'io', kind: 'disp', w: 90, ins: seq('D', 4, true), outs: [], title: 'HEX', tip: 'Hex digit display: shows the 4-bit number D3..D0'},
  MUX2: {cat: 'plex', ins: ['I0', 'I1', 'S'], outs: ['Y'], title: 'MUX 2×1', f: I => [I[2] ? I[1] : I[0]], tip: 'Multiplexer 2×1: Y = I(S)'},
  MUX4: {cat: 'plex', ins: [...seq('I', 4), 'S1', 'S0'], outs: ['Y'], title: 'MUX 4×1', f: I => [I[num(I, 4, 2)] | 0], tip: 'Multiplexer 4×1: Y = I(S1 S0)'},
  MUX8: {cat: 'plex', ins: [...seq('I', 8), 'S2', 'S1', 'S0'], outs: ['Y'], title: 'MUX 8×1', f: I => [I[num(I, 8, 3)] | 0], tip: 'Multiplexer 8×1: Y = I(S2 S1 S0)'},
  DEMUX: {cat: 'plex', ins: ['D', 'S1', 'S0'], outs: seq('Y', 4), title: 'DEMUX 1×4', f: I => hot(num(I, 1, 2), 4, I[0]), tip: 'Demultiplexer 1×4: D goes to Y(S1 S0)'},
  DEC2: {cat: 'plex', ins: ['A1', 'A0', 'EN'], def: {2: 1}, outs: seq('D', 4), title: 'DEC 2×4', f: I => hot(num(I, 0, 2), 4, I[2]), tip: 'Decoder 2×4 with enable (EN = 1 when not wired)'},
  DEC3: {cat: 'plex', ins: ['A2', 'A1', 'A0', 'EN'], def: {3: 1}, outs: seq('D', 8), title: 'DEC 3×8', f: I => hot(num(I, 0, 3), 8, I[3]), tip: 'Decoder 3×8 with enable (EN = 1 when not wired)'},
  ENC4: {cat: 'plex', ins: seq('I', 4), outs: ['Y1', 'Y0', 'V'], title: 'ENC 4×2', f: I => { const k = prio(I, 4); return k < 0 ? [0, 0, 0] : [...bits(k, 2), 1]; }, tip: 'Priority encoder 4×2 (I3 highest), V = some input is 1'},
  ENC8: {cat: 'plex', ins: seq('I', 8), outs: ['Y2', 'Y1', 'Y0', 'V'], title: 'ENC 8×3', f: I => { const k = prio(I, 8); return k < 0 ? [0, 0, 0, 0] : [...bits(k, 3), 1]; }, tip: 'Priority encoder 8×3 (I7 highest), V = some input is 1'},
  BCD7: {cat: 'plex', ins: ['D', 'C', 'B', 'A'], outs: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], title: 'BCD→7SEG', lab: '7SEG DEC', f: I => segs(num(I, 0, 4)), tip: 'BCD / hex to 7-segment decoder (D is the MSB)'},
  HA: {cat: 'arith', ins: ['A', 'B'], outs: ['S', 'C'], title: 'HALF ADD', f: I => [I[0] ^ I[1], I[0] & I[1]], tip: 'Half adder: S = A ⊕ B, C = AB'},
  FA: {cat: 'arith', ins: ['A', 'B', 'Cin'], outs: ['S', 'Cout'], title: 'FULL ADD', f: I => { const s = I[0] + I[1] + I[2]; return [s & 1, s >> 1]; }, tip: 'Full adder: S = A ⊕ B ⊕ Cin'},
  ADD4: {cat: 'arith', ins: [...seq('A', 4, true), ...seq('B', 4, true), 'Cin'], outs: [...seq('S', 4, true), 'Cout'], title: '4-BIT ADD', w: 110,
    f: I => { const s = num(I, 0, 4) + num(I, 4, 4) + (I[8] | 0); return [...bits(s & 15, 4), s >> 4]; }, tip: '4-bit binary adder (ripple carry)'},
  SUB4: {cat: 'arith', ins: [...seq('A', 4, true), ...seq('B', 4, true), 'M'], outs: [...seq('S', 4, true), 'C'], title: 'ADD / SUB', w: 110,
    f: I => { const b = I[8] ? (~num(I, 4, 4)) & 15 : num(I, 4, 4), s = num(I, 0, 4) + b + (I[8] | 0); return [...bits(s & 15, 4), s >> 4]; }, tip: '4-bit adder / subtractor: M = 0 gives A + B, M = 1 gives A − B (2’s complement)'},
  CMP4: {cat: 'arith', ins: [...seq('A', 4, true), ...seq('B', 4, true)], outs: ['A>B', 'A=B', 'A<B'], title: 'COMPARE 4', w: 110,
    f: I => { const a = num(I, 0, 4), b = num(I, 4, 4); return [a > b ? 1 : 0, a === b ? 1 : 0, a < b ? 1 : 0]; }, tip: '4-bit magnitude comparator'},
  SRL: {cat: 'mem', ins: ['S', 'R'], outs: ['Q', "Q'"], title: 'SR LATCH', seq: {n: 2, init: [0, 1], lvl: I => I[0] && I[1] ? [0, 0] : I[0] ? [1, 0] : I[1] ? [0, 1] : null, out: s => s.slice()}, tip: 'SR latch (NOR): S sets, R resets, S = R = 1 is not allowed'},
  DL: {cat: 'mem', ins: ['D', 'EN'], outs: ['Q', "Q'"], title: 'D LATCH', seq: {n: 1, lvl: I => I[1] ? [I[0] | 0] : null, out: QQ}, tip: 'D latch: Q follows D while EN = 1'},
  DFF: {cat: 'mem', ins: ['D', 'CLK'], outs: ['Q', "Q'"], title: 'D FF', seq: {n: 1, clk: 1, next: I => [I[0] | 0], out: QQ}, tip: 'D flip-flop (rising edge): Q ← D'},
  JKFF: {cat: 'mem', ins: ['J', 'K', 'CLK'], outs: ['Q', "Q'"], title: 'JK FF', seq: {n: 1, clk: 2, next: (I, s) => [I[0] && I[1] ? s[0] ^ 1 : I[0] ? 1 : I[1] ? 0 : s[0]], out: QQ}, tip: 'JK flip-flop (rising edge): 00 hold, 01 reset, 10 set, 11 toggle'},
  TFF: {cat: 'mem', ins: ['T', 'CLK'], outs: ['Q', "Q'"], title: 'T FF', seq: {n: 1, clk: 1, next: (I, s) => [I[0] ? s[0] ^ 1 : s[0]], out: QQ}, tip: 'T flip-flop (rising edge): T = 1 toggles'},
  SRFF: {cat: 'mem', ins: ['S', 'R', 'CLK'], outs: ['Q', "Q'"], title: 'SR FF', seq: {n: 1, clk: 2, next: (I, s) => [I[0] && !I[1] ? 1 : I[1] && !I[0] ? 0 : s[0]], out: QQ}, tip: 'SR flip-flop (rising edge): S = R = 1 is not allowed'},
  REG4: {cat: 'mem', ins: [...seq('D', 4, true), 'CLK', 'CLR'], outs: seq('Q', 4, true), title: 'REGISTER 4', seq: {n: 4, clk: 4, next: I => I.slice(0, 4).map(b => b | 0), lvl: I => I[5] ? [0, 0, 0, 0] : null, out: s => s.slice()}, tip: '4-bit register: loads D3..D0 on the rising edge, CLR = 1 clears'},
  SHR4: {cat: 'mem', ins: ['SIN', 'CLK', 'CLR'], outs: seq('Q', 4, true), title: 'SHIFT REG', seq: {n: 4, clk: 1, next: (I, s) => [I[0] | 0, s[0], s[1], s[2]], lvl: I => I[2] ? [0, 0, 0, 0] : null, out: s => s.slice()}, tip: '4-bit shift register: SIN enters Q3 and every bit moves one place right on each rising edge'},
  CNT4: {cat: 'mem', ins: ['EN', 'CLK', 'CLR'], def: {0: 1}, outs: [...seq('Q', 4, true), 'CO'], title: 'COUNTER 4', seq: {n: 4, clk: 1, next: (I, s) => I[0] ? bits((num(s, 0, 4) + 1) & 15, 4) : s.slice(), lvl: I => I[2] ? [0, 0, 0, 0] : null, out: (s, I) => [...s, s.every(b => b) && I && I[0] ? 1 : 0]}, tip: '4-bit binary up counter: counts on each rising edge while EN = 1 (EN = 1 when not wired), CLR = 1 clears'},
  // only in the drawing turned into gates (code, 3D, chips): one D flip-flop
  FF: {cat: '', ins: ['D', 'CLK', 'CLR′'], outs: ['Q'], title: 'D FF', f: () => [0]}
};
const CATS = [['gates', 'Gates'], ['plex', 'MUX & decoders'], ['arith', 'Arithmetic'], ['mem', 'Flip-flops'], ['io', 'Clock & displays']];
const isSeq = t => !!(DEF[t] && DEF[t].seq);
const kindOf = t => DEF[t].kind || 'blk';
// pins and size of one part (gates can have 2–4 inputs)
function spec(p){
  const D = DEF[p.t] || DEF.AND, k = kindOf(p.t);
  const n = D.gate ? Math.min(Math.max(p.n | 0 || 2, 2), 4) : 0;
  const ins = D.gate ? seq('', n).map((_, i) => String.fromCharCode(65 + i)) : D.ins, outs = D.outs || [''];
  let w, h, ip, op;
  if (k === 'gate'){ w = 80; h = D.gate ? 20 * (n + 1) : 40; ip = ins.map((_, i) => ins.length === 1 ? h / 2 : 20 * (i + 1)); op = [h / 2]; }
  else if (k === 'io'){ w = D.w; h = 40; ip = [20]; op = [20]; }
  else {
    const rows = Math.max(ins.length, outs.length, k === 'disp' ? 4 : 1); w = D.w || 100; h = 40 + 20 * rows;
    const off = L => Math.floor((rows - L) / 2) * 20;
    ip = ins.map((_, i) => 40 + off(ins.length) + 20 * i); op = outs.map((_, i) => 40 + off(outs.length) + 20 * i);
  }
  return {ins, outs, w, h, ip, op, def: D.def || {}};
}
const TYPES = {}; Object.keys(DEF).forEach(t => { const s = spec({t}); TYPES[t] = {w: s.w, h: s.h, ins: s.ins.length, outs: s.outs.length}; });
const v = $('#v-circuit');
const BOX = '<rect x="9" y="1" width="16" height="18" rx="2"/>';
const ICON = {IN: '<rect x="4" y="3" width="18" height="14" rx="3"/><path d="M22 10h10"/>', OUT: '<path d="M2 10h10"/><circle cx="22" cy="10" r="7"/>',
  NOT: '<path d="M2 10h7M9 3l15 7-15 7zM28 10h6"/><circle cx="26" cy="10" r="2"/>', BUF: '<path d="M2 10h7M9 3l15 7-15 7zM24 10h10"/>',
  AND: '<path d="M2 6h6M2 14h6M8 2h10a8 8 0 0 1 0 16H8zM26 10h8"/>', OR: '<path d="M2 6h8M2 14h8M7 2c12 0 16 4 19 8-3 4-7 8-19 8 3-4 3-12 0-16zM26 10h8"/>',
  XOR: '<path d="M2 6h8M2 14h8M9 2c11 0 15 4 18 8-3 4-7 8-18 8 3-4 3-12 0-16zM5 2c3 4 3 12 0 16M27 10h7"/>',
  NAND: '<path d="M2 6h6M2 14h6M8 2h8a8 8 0 0 1 0 16H8zM28 10h6"/><circle cx="26" cy="10" r="2"/>',
  NOR: '<path d="M2 6h8M2 14h8M6 2c11 0 15 4 18 8-3 4-7 8-18 8 3-4 3-12 0-16zM28 10h6"/><circle cx="26" cy="10" r="2"/>',
  XNOR: '<path d="M2 6h8M2 14h8M8 2c10 0 14 4 17 8-3 4-7 8-17 8 3-4 3-12 0-16zM4 2c3 4 3 12 0 16M29 10h5"/><circle cx="27" cy="10" r="2"/>',
  CLK: '<rect x="2" y="3" width="22" height="14" rx="3"/><path d="M5 13V7h4v6h4V7h4v6h3M24 10h10"/>',
  C0: '<rect x="6" y="3" width="16" height="14" rx="2"/><ellipse cx="14" cy="10" rx="2.6" ry="4"/><path d="M22 10h10"/>',
  C1: '<rect x="6" y="3" width="16" height="14" rx="2"/><path d="M12 7.5l2.5-2v9.5M22 10h10"/>',
  SEG7: '<rect x="8" y="1" width="20" height="18" rx="2"/><path d="M14 4h8M14 10h8M14 16h8M14 4v12M22 4v12"/>',
  HEX: '<rect x="8" y="1" width="20" height="18" rx="2"/><path d="M14 4h8M14 10h8M14 16h8M14 4v12M22 10v6"/>',
  mux: '<path d="M10 1l14 4v10l-14 4zM2 6h8M2 14h8M24 10h10"/>', demux: '<path d="M10 5l14-4v18l-14-4zM2 10h8M24 6h10M24 14h10"/>',
  dec: BOX + '<path d="M2 7h7M2 13h7M25 4h9M25 8h9M25 12h9M25 16h9"/>', enc: BOX + '<path d="M2 4h7M2 8h7M2 12h7M2 16h7M25 7h9M25 13h9"/>',
  seg: BOX + '<path d="M14 5h6M14 10h6M14 15h6M14 5v10M20 5v10M2 10h7M25 10h9"/>',
  add: BOX + '<path d="M13 10h8M17 6v8M2 6h7M2 14h7M25 10h9"/>', cmp: BOX + '<path d="M13 8h8M13 12h8M2 6h7M2 14h7M25 10h9"/>',
  latch: BOX + '<path d="M2 6h7M2 14h7M25 6h9M25 14h9"/>', ff: BOX + '<path d="M9 11l4 3-4 3M2 6h7M2 14h7M25 6h9M25 14h9"/>',
  reg: BOX + '<path d="M9 11l4 3-4 3M2 6h7M25 4h9M25 8h9M25 12h9M25 16h9"/>'};
const ICK = {MUX2: 'mux', MUX4: 'mux', MUX8: 'mux', DEMUX: 'demux', DEC2: 'dec', DEC3: 'dec', ENC4: 'enc', ENC8: 'enc', BCD7: 'seg', HA: 'add', FA: 'add', ADD4: 'add', SUB4: 'add', CMP4: 'cmp',
  SRL: 'latch', DL: 'latch', DFF: 'ff', JKFF: 'ff', TFF: 'ff', SRFF: 'ff', REG4: 'reg', SHR4: 'reg', CNT4: 'reg'};
const icon = t => `<svg viewBox="0 0 36 20">${ICON[t] || ICON[ICK[t]] || BOX}</svg>`;
const plab = t => DEF[t].lab || t;
let cat = EC.store.get('circuit.cat', 'gates'); if (!CATS.some(c => c[0] === cat)) cat = 'gates';
const palHtml = () => Object.keys(DEF).filter(t => DEF[t].cat === cat).map(t => `<button class="pal" data-t="${t}" aria-pressed="false" title="${esc(DEF[t].tip || DEF[t].title || t)}">${icon(t)}${esc(plab(t))}</button>`).join('');
v.innerHTML = `<div class="cbar"><div class="ccats" role="tablist" aria-label="Part groups">${CATS.map(([k, l]) => `<button class="btn sm" role="tab" data-cat="${k}" aria-pressed="${k === cat}">${l}</button>`).join('')}</div><div class="ctool">${palHtml()}
 </div><div class="cact">
 <button class="btn sm ub" id="cundo" title="Undo (Ctrl+Z)" disabled><svg viewBox="0 0 24 24" class="bi"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>Undo</button><button class="btn sm ub" id="credo" title="Redo (Ctrl+Y)" disabled><svg viewBox="0 0 24 24" class="bi"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>Redo</button><button class="btn sm" id="cdel">Delete</button><button class="btn sm" id="cfit">Fit</button><button class="btn sm" id="cclr">Clear All</button>
 <select class="inp" id="cpre" aria-label="Load an example circuit" style="width:auto;min-width:170px;flex:none;min-height:38px;font-size:14px"><option value="">Examples…</option><option value="pg">Parity Generator 4-bit</option><option value="pgc">Parity Generator + Checker</option><option value="ha">Half Adder</option><option value="fa">Full Adder</option><option value="haz">Static hazard (glitch)</option><option value="mux">MUX 2×1</option><option value="dec">Decoder 2×4</option><option value="add4">4-bit Adder</option><option value="seg">BCD → 7-segment</option><option value="dff">D Flip-Flop</option><option value="jk">JK Flip-Flop</option><option value="cnt">4-bit Counter</option><option value="ripple">Ripple Counter (T flip-flops)</option><option value="shift">Shift Register</option></select>
 <button class="btn sm" id="cclk" aria-pressed="false" title="Let every CLK tick by itself">▶ Clock</button><button class="btn sm" id="ctt" aria-pressed="true">Truth Table</button><button class="btn sm" id="ccode" title="Export as Verilog, VHDL or C">Code</button><button class="btn sm" id="c3d" title="See this circuit as a 3D board">3D</button><button class="btn sm pri" id="cbb" title="Build this circuit with real 74HC chips on a breadboard (no Arduino), step by step">→ Chips on breadboard</button><button class="btn sm" id="cino" title="Make an Arduino sketch from this circuit and run it in the Arduino simulator (the Arduino does the logic)">→ Arduino code</button>
 <span class="clab" id="clab" hidden><input class="inp" id="clabi" data-mk maxlength="6" aria-label="Label" autocomplete="off" spellcheck="false"></span>
 <span class="clab" id="cnin" hidden><select class="inp" id="cnini" aria-label="Number of inputs" style="width:auto;min-height:36px"><option value="2">2 inputs</option><option value="3">3 inputs</option><option value="4">4 inputs</option></select></span>
</div></div>
<div class="cwrap"><svg id="csvg" class="full" style="position:relative;width:100%;height:100%"><defs><pattern id="cgrid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" style="fill:none;stroke:var(--grid);stroke-width:1"/></pattern></defs><rect x="-20000" y="-20000" width="40000" height="40000" fill="url(#cgrid)"/><g id="cw"></g><g id="cp"></g><path id="ctmp" class="wire" style="stroke-dasharray:6 5" d=""/></svg>
 <aside class="tt" id="tt"><div class="exprs" id="tseq" hidden></div><div class="exprs" id="texp"></div><details class="exprs" id="tdly"><summary>Gate delays: critical path, highest clock, glitches</summary><div id="tdlb"></div></details><div class="scroll" style="flex:1" id="ttab"></div></aside></div>`;
EC.fx.allParts && EC.fx.allParts(v);
EC.fx.split(v.querySelector('.cwrap'), $('#csvg'), 'logic', 'Truth Table');
const svg = $('#csvg'), gw = $('#cw'), gp = $('#cp'), tmp = $('#ctmp');
let C = EC.store.get('circuit', null) || preset('pgc');
C.parts = C.parts.filter(p => DEF[p.t]);
let sel = null, arm = null, cam = {x: -20, y: -20, z: 1}, val = {}, nid = 1, VO = {}, VI = {};
const reId = () => { nid = 1; C.parts.forEach(p => nid = Math.max(nid, p.id + 1)); C.wires.forEach(w => nid = Math.max(nid, w.id + 1)); };
reId();
// every change is saved and recorded for Undo / Redo
// input switch positions and stored flip-flop states are not undo steps (they are what you test with); undo keeps them as they are
const H = EC.hist(() => ({parts: C.parts.map(({v, s, pc, ...q}) => q), wires: C.wires}), st => {
  const vs = {}; C.parts.forEach(q => { vs[q.id] = q; });
  st.parts.forEach(q => { const o = vs[q.id]; if (o){ if (o.v != null) q.v = o.v; if (o.s) q.s = o.s; if (o.pc != null) q.pc = o.pc; } });
  C = st; reId(); sel = null; EC.store.set('circuit', C); render();
}, h => { $('#cundo').disabled = !h.canUndo; $('#credo').disabled = !h.canRedo; });
const save = merge => { EC.store.set('circuit', C); H.commit(merge); };
const part = id => C.parts.find(p => p.id === id);
function pins(p){
  const s = spec(p), o = [];
  s.outs.forEach((_, n) => o.push({k: 'o', n, x: p.x + s.w, y: p.y + s.op[n]}));
  s.ins.forEach((_, n) => o.push({k: 'i', n, x: p.x, y: p.y + s.ip[n]}));
  return o;
}
const srcMap = CC => { const m = {}; CC.wires.forEach(w => { (m[w.b] = m[w.b] || [])[w.p] = [w.a, w.o | 0]; }); return m; };
// ---------- simulation ----------
// gates settle until nothing changes; then every flip-flop whose clock went 0 → 1 takes its next state (all at once), and it settles again.
// live: keep the new states and clock levels in the parts (the drawing); otherwise work on a copy (truth table).
// mem: an object that holds the states instead of the drawing (used to try a clock sequence without touching it)
function run(over, live, mem){
  const src = srcMap(C), O = {}, I = {}, S = {};
  for (const p of C.parts){
    const D = DEF[p.t];
    if (D.seq && mem){ S[p.id] = mem[p.id] || {s: (D.seq.init || new Array(D.seq.n).fill(0)).slice(), pc: null}; mem[p.id] = S[p.id]; O[p.id] = D.seq.out(S[p.id].s); }
    else if (D.seq){ const s0 = Array.isArray(p.s) && p.s.length === D.seq.n ? p.s.slice() : (D.seq.init || new Array(D.seq.n).fill(0)).slice(); S[p.id] = {s: s0, pc: p.pc == null ? null : p.pc | 0}; O[p.id] = D.seq.out(s0); }
    else if (p.t === 'IN' || p.t === 'CLK') O[p.id] = [over && p.id in over ? over[p.id] | 0 : p.v | 0];
    else O[p.id] = new Array(Math.max(spec(p).outs.length, 1)).fill(0);
  }
  const inv = p => { const sp = spec(p), s = src[p.id] || []; return sp.ins.map((_, i) => s[i] && O[s[i][0]] ? O[s[i][0]][s[i][1]] | 0 : sp.def[i] | 0); };
  const settle = () => {
    for (let pass = 0; pass < 120; pass++){
      let ch = false;
      for (const p of C.parts){
        if (p.t === 'IN' || p.t === 'CLK') continue;
        const D = DEF[p.t], x = inv(p); I[p.id] = x;
        let nv;
        if (D.seq){ const st = S[p.id]; if (D.seq.lvl){ const ns = D.seq.lvl(x, st.s); if (ns) st.s = ns; } nv = D.seq.out(st.s, x); }
        else if (p.t === 'OUT') nv = [x[0]];
        else if (D.f) nv = D.f(x, p);
        else nv = [0];
        const old = O[p.id];
        if (nv.length !== old.length || nv.some((b, k) => b !== old[k])){ O[p.id] = nv; ch = true; }
      }
      if (!ch) break;
    }
  };
  for (let it = 0; it < 40; it++){
    settle();
    const fire = [];
    for (const p of C.parts){
      const D = DEF[p.t]; if (!D.seq || D.seq.clk == null) continue;
      const st = S[p.id], c = (I[p.id] || [])[D.seq.clk] | 0;
      if (st.pc === null){ st.pc = c; continue; } // a new flip-flop: its clock level now is no edge
      if (c && !st.pc) fire.push([st, D.seq.next(I[p.id], st.s)]);
      st.pc = c;
    }
    if (!fire.length) break;
    fire.forEach(([st, ns]) => { st.s = ns; });
    if (it === 39) settle();
  }
  if (live) C.parts.forEach(p => { if (S[p.id]){ p.s = S[p.id].s; p.pc = S[p.id].pc; } });
  const V = {}; Object.keys(O).forEach(id => { O[id].forEach((b, k) => { V[k ? id + '.' + k : id] = b; }); });
  return {V, O, I};
}
const simulate = over => run(over, false).V;
const hasSeq = () => C.parts.some(p => isSeq(p.t));
// ---------- the same circuit with plain 2-input gates only (for code, 3D, chips and the Arduino) ----------
// mode 'gates' (3D, chips): latches are pairs of NORs and a flip-flop's clear is active low, like a 74HC74.
// mode 'ff' (code, Arduino, delays): LAT parts and an active-high clear.
const flatM = {};
const stBit = q => { const p = part(q.ref[0]), D = p && DEF[p.t].seq; if (!D) return 0; const s = Array.isArray(p.s) && p.s.length === D.n ? p.s : D.init || [0, 0, 0, 0], b = s[q.ref[1] % D.n] | 0; return q.ref[1] >= D.n ? b ^ 1 : b; };
function flat(mode = 'gates'){
  const key = JSON.stringify([C.parts.map(p => [p.id, p.t, p.n, p.x, p.y, p.lab]), C.wires]);
  const M = flatM[mode] && flatM[mode].key === key ? flatM[mode] : (flatM[mode] = {key, C: build(mode)});
  M.C.parts.forEach(q => { if (q.t === 'IN'){ const p = part(q.id); if (p) q.v = p.v | 0; } if (q.ref) q.st = stBit(q); });
  return M.C;
}
function build(mode){
  const src = srcMap(C), P = [], W = [], al = {}, pend = []; let fid = 100000;
  const BASIC = {NOT: 1, AND: 1, OR: 1, XOR: 1, NAND: 1, NOR: 1, XNOR: 1};
  const mk = (t, a, b, at, id) => { const g = {id: id || fid++, t, x: at.x, y: at.y, lab: '', v: 0}; P.push(g); if (a) pend.push([a, g.id, 0]); if (b) pend.push([b, g.id, 1]); return {g: g.id}; };
  
  for (const p of C.parts){
    const D = DEF[p.t], sp = spec(p), s = src[p.id] || [];
    if (p.t === 'IN' || p.t === 'CLK'){ P.push({id: p.id, t: 'IN', x: p.x, y: p.y, lab: p.lab || (p.t === 'CLK' ? 'CLK' : ''), v: p.v | 0, clk: p.t === 'CLK' ? 1 : 0}); al[p.id + '.0'] = {g: p.id}; continue; }
    let k = 0; const at = () => { const q = {x: p.x + (k % 3) * 100, y: p.y + Math.floor(k / 3) * 80}; k++; return q; };
    const o = {}; Object.keys(BASIC).forEach(t => { o[t] = (a, b) => mk(t, a, b, at()); });
    o.c0 = () => mk('AND', null, null, at()); o.c1 = () => mk('NOT', null, null, at());
    const nots = new Map();
    o.inv = a => { const key = a ? JSON.stringify(a) : 'z'; if (!nots.has(key)) nots.set(key, o.NOT(a)); return nots.get(key); };
    o.tree = (t, L) => { L = L.slice(); if (!L.length) return t === 'AND' ? o.c1() : o.c0(); while (L.length > 1){ const nx = []; for (let i = 0; i < L.length; i += 2) nx.push(i + 1 < L.length ? o[t](L[i], L[i + 1]) : L[i]); L = nx; } return L[0]; };
    let one = null; const I = sp.ins.map((_, i) => s[i] ? {n: s[i]} : (sp.def[i] ? (one = one || o.c1()) : null));
    if (p.t === 'OUT'){ P.push({id: p.id, t: 'OUT', x: p.x, y: p.y, lab: p.lab, v: 0}); if (I[0]) pend.push([I[0], p.id, 0]); continue; }
    if (kindOf(p.t) === 'disp') continue;
    let outs;
    if (D.seq){
      const bit = (t, k) => { const g = mk(t, null, null, at()), q = P[P.length - 1]; q.ref = [p.id, k]; q.note = (p.lab || D.title || p.t) + (D.seq.n > 1 ? ', bit ' + (D.seq.n - 1 - k) : ''); return g; };
      const link = (r, g, pin) => { if (r) pend.push([r, g.g, pin]); };
      // n flip-flops with one clock and one clear; d(q) gives their D inputs
      const ffs = (n, ck, clr, d) => { const q = seq('', n).map((_, k) => bit('FF', k)), ds = d(q), c = clr && (mode === 'ff' ? clr : o.inv(clr)); q.forEach((g, k) => { link(ds[k], g, 0); link(ck, g, 1); link(c, g, 2); }); return q; };
      const latch = (S, R) => {
        if (mode === 'ff'){ const q = bit('LAT', 0); link(S, q, 0); link(R, q, 1); return [q, o.NOR(S, q)]; }
        const q = bit('NOR', 0), n = bit('NOR', D.seq.n === 2 && p.t === 'SRL' ? 1 : D.seq.n); link(R, q, 0); link(n, q, 1); link(S, n, 0); link(q, n, 1); return [q, n];
      };
      const one1 = f => { const q = ffs(1, I[D.seq.clk], null, ([g]) => [f(g)])[0]; return [q, o.inv(q)]; };
      if (p.t === 'SRL') outs = latch(I[0], I[1]);
      else if (p.t === 'DL') outs = latch(o.AND(I[0], I[1]), o.AND(o.inv(I[0]), I[1]));
      else if (p.t === 'DFF') outs = one1(() => I[0]);
      else if (p.t === 'TFF') outs = one1(q => o.XOR(I[0], q));
      else if (p.t === 'JKFF') outs = one1(q => o.OR(o.AND(I[0], o.inv(q)), o.AND(o.inv(I[1]), q)));
      else if (p.t === 'SRFF') outs = one1(q => o.OR(o.AND(I[0], o.inv(I[1])), o.AND(q, o.XNOR(I[0], I[1]))));
      else if (p.t === 'REG4') outs = ffs(4, I[4], I[5], () => I.slice(0, 4));
      else if (p.t === 'SHR4') outs = ffs(4, I[1], I[2], q => [I[0], q[0], q[1], q[2]]);
      else { // counter: bit k toggles when every lower bit is 1 (and EN)
        let co = null;
        outs = ffs(4, I[1], I[2], q => { const d = []; let c = s[0] ? I[0] : null; for (let k = 3; k >= 0; k--){ d[k] = c ? o.XOR(q[k], c) : o.inv(q[k]); c = c ? o.AND(c, q[k]) : q[k]; } co = c; return d; });
        outs = [...outs, co];
      }
    } else if (BASIC[p.t] && sp.ins.length <= 2) outs = [mk(p.t, I[0], I[1], p, p.id)];
    else if (D.gate){ const base = {NAND: 'AND', NOR: 'OR', XNOR: 'XOR'}[p.t]; outs = [base ? o[p.t](o.tree(base, I.slice(0, -1)), I[I.length - 1]) : o.tree(p.t, I)]; }
    else if (p.t === 'BUF') outs = [I[0]];
    else if (p.t === 'C0') outs = [o.c0()];
    else if (p.t === 'C1') outs = [o.c1()];
    else if (p.t === 'HA') outs = [o.XOR(I[0], I[1]), o.AND(I[0], I[1])];
    else if (p.t === 'FA'){ const x = o.XOR(I[0], I[1]); outs = [o.XOR(x, I[2]), o.OR(o.AND(I[0], I[1]), o.AND(x, I[2]))]; }
    else if (p.t === 'ADD4' || p.t === 'SUB4'){
      let c = I[8]; const S4 = [];
      for (let b = 3; b >= 0; b--){ const A = I[b], B = p.t === 'SUB4' ? o.XOR(I[4 + b], I[8]) : I[4 + b], x = o.XOR(A, B); S4.unshift(o.XOR(x, c)); c = o.OR(o.AND(A, B), o.AND(x, c)); }
      outs = [...S4, c];
    } else if (p.t === 'CMP4'){
      const x = [0, 1, 2, 3].map(i => o.XNOR(I[i], I[4 + i])), gt = [], lt = [];
      for (let i = 0; i < 4; i++){ const pre = x.slice(0, i); gt.push(o.tree('AND', [...pre, I[i], o.inv(I[4 + i])])); lt.push(o.tree('AND', [...pre, o.inv(I[i]), I[4 + i]])); }
      outs = [o.tree('OR', gt), o.tree('AND', x), o.tree('OR', lt)];
    } else if (p.t === 'MUX8'){
      const sel = k => [0, 1, 2].map(j => (k >> (2 - j)) & 1 ? I[8 + j] : o.inv(I[8 + j]));
      outs = [o.tree('OR', seq('', 8).map((_, k) => o.tree('AND', [I[k], ...sel(k)])))];
    } else {
      // any other block: its truth table, minimised to a sum of products
      const n = sp.ins.length, no = sp.outs.length; outs = [];
      for (let j = 0; j < no; j++){
        const ones = []; for (let m = 0; m < (1 << n); m++) if (D.f(bits(m, n), p)[j]) ones.push(m);
        const primes = ones.length ? EC.logic.minimize(n, ones, []) : [];
        const terms = primes.map(pr => { const lits = []; for (let i = 0; i < n; i++){ const bit = 1 << (n - 1 - i); if (pr.m & bit) continue; lits.push(pr.v & bit ? I[i] : o.inv(I[i])); } return o.tree('AND', lits); });
        outs.push(terms.length ? o.tree('OR', terms) : o.c0());
      }
    }
    outs.forEach((r, j) => { al[p.id + '.' + j] = r; });
  }
  const res = (r, d = 0) => { if (!r || d > 60) return null; if (r.g != null) return r.g; const q = al[r.n[0] + '.' + r.n[1]]; return q === undefined ? null : res(q, d + 1); };
  pend.forEach(([r, b, pin]) => { const a = res(r); if (a != null) W.push({id: 500000 + W.length, a, b, p: pin}); });
  // gates made here whose output goes nowhere are left out
  let P2 = P, W2 = W;
  if (hasSeq()) for (;;){ const used = new Set(W2.map(w => w.a)), n = P2.length; P2 = P2.filter(q => q.id < 100000 || used.has(q.id)); if (P2.length === n) break; const live = new Set(P2.map(q => q.id)); W2 = W2.filter(w => live.has(w.b)); }
  return {parts: P2, wires: W2, made: P2.some(q => q.id >= 100000), seq: hasSeq()};
}
function simFlat(F, over){
  const V = {}, src = {}; F.wires.forEach(w => { (src[w.b] = src[w.b] || [])[w.p] = w.a; });
  const FN = {NOT: a => a ^ 1, AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b, NAND: (a, b) => (a & b) ^ 1, NOR: (a, b) => (a | b) ^ 1, XNOR: (a, b) => (a ^ b) ^ 1};
  F.parts.forEach(p => { V[p.id] = p.t === 'IN' ? (over && p.id in over ? over[p.id] : p.v | 0) : p.ref ? p.st | 0 : 0; });
  // stored bits stay as they are until the gates around them have settled
  let hold = F.parts.some(p => p.ref && p.t !== 'FF');
  for (let pass = 0; pass < 200; pass++){
    let ch = false;
    for (const p of F.parts){
      if (p.t === 'IN' || p.t === 'LAT' || (hold && p.ref)) continue;
      if (p.t === 'FF'){ const c = (src[p.id] || [])[2], q = c != null && !V[c] ? 0 : p.st | 0; if (q !== V[p.id]){ V[p.id] = q; ch = true; } continue; }
      const s = src[p.id] || [], a = s[0] != null ? V[s[0]] : 0, b = s[1] != null ? V[s[1]] : 0, nv = p.t === 'OUT' ? a : FN[p.t](a, b);
      if (nv !== V[p.id]){ V[p.id] = nv; ch = true; }
    }
    if (!ch){ if (!hold) break; hold = false; }
  }
  return V;
}
function wpath(w, CC){
  const find = id => (CC ? CC.parts.find(p => p.id === id) : part(id));
  const a = find(w.a), b = find(w.b); if (!a || !b) return '';
  const s = pins(a).find(q => q.k === 'o' && q.n === (w.o | 0)), e = pins(b).find(q => q.k === 'i' && q.n === w.p); if (!s || !e) return '';
  if (e.x >= s.x + 20){ const m = Math.round((s.x + (e.x - s.x) / 2) / 10) * 10 + (w.p % 3) * 5 + (w.o | 0) % 2 * 5; return `M${s.x} ${s.y}H${m}V${e.y}H${e.x}`; }
  const yb = Math.max(a.y + spec(a).h, b.y + spec(b).h) + 20 + (w.p % 3) * 6;
  return `M${s.x} ${s.y}H${s.x + 15}V${yb}H${e.x - 15}V${e.y}H${e.x}`;
}
// the corners of a wire, the same path wpath() draws
function wpoints(w, CC){
  const d = wpath(w, CC); if (!d) return null;
  const pts = []; let x = 0, y = 0;
  d.replace(/([MHV])\s*(-?[\d.]+)(?:\s+(-?[\d.]+))?/g, (_, c, a, b) => { if (c === 'M'){ x = +a; y = +b; } else if (c === 'H') x = +a; else y = +a; pts.push([x, y]); });
  return pts;
}
const ON = 'fill:var(--on);stroke:var(--on)';
function segSvg(x0, y0, sw, sh, lit){
  const L = [[x0, y0, x0 + sw, y0], [x0 + sw, y0, x0 + sw, y0 + sh / 2], [x0 + sw, y0 + sh / 2, x0 + sw, y0 + sh], [x0, y0 + sh, x0 + sw, y0 + sh], [x0, y0 + sh / 2, x0, y0 + sh], [x0, y0, x0, y0 + sh / 2], [x0, y0 + sh / 2, x0 + sw, y0 + sh / 2]];
  return L.map((l, i) => `<path d="M${l[0]} ${l[1]}L${l[2]} ${l[3]}" style="fill:none;stroke-linecap:round;stroke-width:6;stroke:${lit[i] ? 'var(--on)' : 'var(--line)'};${lit[i] ? 'filter:drop-shadow(0 0 4px var(--on))' : ''}"/>`).join('');
}
function shape(p){
  const {x, y} = p, sp = spec(p), O = VO[p.id] || [], I = VI[p.id] || [], on = O[0] | 0, k = kindOf(p.t);
  let s = '';
  if (p.t === 'IN' || p.t === 'CLK'){
    s = `<rect class="gate" x="${x}" y="${y}" width="${sp.w - 10}" height="40" rx="8" style="${on ? ON : ''}"/>` + (p.t === 'CLK'
      ? `<path d="M${x + 9} ${y + 27}V${y + 13}h8v14h8V${y + 13}h8v14h8" style="fill:none;stroke-width:2;stroke:${on ? 'var(--acc-ink)' : 'var(--ink)'}"/>`
      : `<text x="${x + 25}" y="${y + 26}" text-anchor="middle" style="font-size:16px;${on ? 'fill:var(--acc-ink)' : ''}">${on}</text>`)
      + `<path class="wire ${on ? 'on' : ''}" d="M${x + sp.w - 10} ${y + 20}H${x + sp.w}"/><text x="${x - 6}" y="${y + 25}" text-anchor="end">${esc(p.lab || '')}</text>`;
  } else if (p.t === 'OUT') s = `<path class="wire ${on ? 'on' : ''}" d="M${x} ${y + 20}H${x + 8}"/><circle class="gate" cx="${x + 22}" cy="${y + 20}" r="14" style="${on ? ON + ';filter:drop-shadow(0 0 6px var(--on))' : ''}"/><text x="${x + 42}" y="${y + 25}">${esc(p.lab)}</text>`;
  else if (p.t === 'C0' || p.t === 'C1') s = `<rect class="gate" x="${x + 4}" y="${y + 6}" width="28" height="28" rx="5" style="${on ? ON : ''}"/><text x="${x + 18}" y="${y + 26}" text-anchor="middle" style="font-size:15px;${on ? 'fill:var(--acc-ink)' : ''}">${on}</text><path class="wire ${on ? 'on' : ''}" d="M${x + 32} ${y + 20}H${x + 40}"/>`;
  else if (k === 'gate'){
    const H = sp.h, neg = /^N|XNOR/.test(p.t) || p.t === 'NOT', cy = y + H / 2;
    s += sp.ip.map(yy => `<path class="wire" d="M${x} ${y + yy}H${x + 18}"/>`).join('');
    const ox = neg ? x + 73 : x + 66;
    s += `<path class="wire ${on ? 'on' : ''}" d="M${ox} ${cy}H${x + sp.w}"/>`;
    if (p.t === 'NOT' || p.t === 'BUF') s += `<path class="gate" d="M${x + 14} ${y + 4}L${x + 62} ${cy}L${x + 14} ${y + 36}Z"/>`;
    else if (/AND/.test(p.t)) s += `<path class="gate" d="M${x + 12} ${y + 5}H${x + 38}A25 ${(H - 10) / 2} 0 0 1 ${x + 38} ${y + H - 5}H${x + 12}Z"/>`;
    else {
      const b = /XOR|XNOR/.test(p.t) ? 6 : 0;
      s += `<path class="gate" d="M${x + 10 + b} ${y + 5}Q${x + 48} ${y + 5} ${x + 64} ${cy}Q${x + 48} ${y + H - 5} ${x + 10 + b} ${y + H - 5}Q${x + 24 + b} ${cy} ${x + 10 + b} ${y + 5}Z"/>`;
      if (b) s += `<path class="gate" style="fill:none" d="M${x + 9} ${y + 5}Q${x + 23} ${cy} ${x + 9} ${y + H - 5}"/>`;
    }
    if (neg) s += `<circle class="gate" cx="${x + (p.t === 'NOT' ? 66 : 68)}" cy="${cy}" r="4.5"/>`;
    s += `<text class="plab" x="${x + 40}" y="${y + H + 14}" text-anchor="middle">${p.t}${sp.ins.length > 2 ? sp.ins.length : ''}</text>`;
  } else {
    const D = DEF[p.t];
    s += `<rect class="gate" x="${x}" y="${y}" width="${sp.w}" height="${sp.h}" rx="6"/><text x="${x + sp.w / 2}" y="${y + 20}" text-anchor="middle" style="font-size:12px">${esc(D.title || p.t)}</text>`;
    s += sp.ins.map((nm, i) => {
      const yy = y + sp.ip[i], clk = nm === 'CLK' && D.seq;
      return (clk ? `<path class="gate" style="fill:none;stroke-width:1.6" d="M${x} ${yy - 6}L${x + 9} ${yy}L${x} ${yy + 6}"/>` : '') + `<text class="plab" x="${x + (clk ? 12 : 7)}" y="${yy + 4}">${esc(nm)}</text>`;
    }).join('');
    s += sp.outs.map((nm, i) => `<text class="plab" x="${x + sp.w - 7}" y="${y + sp.op[i] + 4}" text-anchor="end" style="${O[i] ? 'fill:var(--on)' : ''}">${esc(nm)}</text>`).join('');
    if (k === 'disp'){
      const lit = p.t === 'HEX' ? segs(num(I, 0, 4)) : I, sw = 30, sh = Math.min(sp.h - 60, 80), x0 = x + sp.w - sw - 14, y0 = y + 34 + (sp.h - 40 - sh) / 2 - 4;
      s += segSvg(x0, y0, sw, sh, lit);
    }
  }
  const ps = pins(p).map(q => `<circle class="pin ${(q.k === 'o' ? O[q.n] : I[q.n]) ? 'on' : ''}" cx="${q.x}" cy="${q.y}" r="4.5"/>`).join('');
  return `<g class="part ${sel && sel.k === 'p' && sel.id === p.id ? 'sel' : ''}${EC.fx.glowAttr('c' + p.id)}" data-p="${p.id}"><rect class="hit" x="${x - 4}" y="${y - 4}" width="${sp.w + 8}" height="${sp.h + 8}"/>${s}${ps}</g>`;
}
// ---------- timing diagram (clocked circuits) ----------
let wave = [];
const sigs = () => {
  const byLab = (a, b) => (a.lab || '').localeCompare(b.lab || '', 'en', {numeric: true});
  return [...C.parts.filter(p => p.t === 'CLK').sort(byLab), ...C.parts.filter(p => p.t === 'IN').sort(byLab), ...C.parts.filter(p => p.t === 'OUT').sort(byLab)];
};
function sample(){
  const S = sigs(), row = {}; S.forEach(p => { row[p.id] = (VO[p.id] || [])[0] | 0; });
  const last = wave[wave.length - 1];
  if (last && S.every(p => last[p.id] === row[p.id])) return;
  wave.push(row); if (wave.length > 40) wave.shift();
}
function waveSvg(){
  const S = sigs(); if (!S.length || !wave.length) return '';
  const cw = 16, rh = 24, lw = 56, W = lw + cw * wave.length + 6;
  const rows = S.map((p, r) => {
    const top = r * rh + 4; let d = '', prev = null;
    wave.forEach((row, i) => { const yy = top + (row[p.id] ? 3 : rh - 7), x0 = lw + i * cw; d += prev == null ? `M${x0} ${yy}` : (prev !== yy ? `V${yy}` : ''); d += `H${x0 + cw}`; prev = yy; });
    return `<text x="${lw - 6}" y="${top + rh / 2 + 3}" text-anchor="end" style="font-size:11px;${p.t === 'OUT' ? 'fill:var(--acc)' : ''}">${esc(p.lab || p.t)}</text><path d="${d}" style="fill:none;stroke-width:2;stroke:${p.t === 'OUT' ? 'var(--acc)' : p.t === 'CLK' ? 'var(--on)' : 'var(--ink)'}"/>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${S.length * rh + 6}" style="width:100%;max-width:${W * 1.4}px;height:auto;display:block">${rows}</svg>`;
}
function render(){
  const r = run(null, true); val = r.V; VO = r.O; VI = r.I;
  gw.innerHTML = C.wires.map(w => `<path class="wire ${(VO[w.a] || [])[w.o | 0] ? 'on' : ''} ${sel && sel.k === 'w' && sel.id === w.id ? 'sel' : ''}" data-w="${w.id}" d="${wpath(w)}"/><path class="hit" data-w="${w.id}" d="${wpath(w)}" style="stroke:transparent;stroke-width:16;fill:none"/>`).join('') + C.wires.filter(w => (VO[w.a] || [])[w.o | 0]).map(w => `<path class="pls" d="${wpath(w)}" style="animation-delay:-${Math.round(performance.now() % 1000)}ms"/>`).join('');
  gp.innerHTML = C.parts.map(shape).join('');
  const sp = sel && sel.k === 'p' ? part(sel.id) : null;
  $('#clab').hidden = !(sp && (sp.t === 'IN' || sp.t === 'OUT' || sp.t === 'CLK'));
  if (sp && !$('#clab').hidden && document.activeElement !== $('#clabi')) $('#clabi').value = sp.lab || '';
  $('#cnin').hidden = !(sp && DEF[sp.t].gate);
  if (sp && DEF[sp.t].gate) $('#cnini').value = String(spec(sp).ins.length);
  if (hasSeq() || C.parts.some(p => p.t === 'CLK')) sample();
  table(); delays();
  if (EC.logic3d && EC.logic3d.sync) EC.logic3d.sync(); if (EC.bb2d && EC.bb2d.sync) EC.bb2d.sync();
}
function view(){ const r = svg.getBoundingClientRect(); svg.setAttribute('viewBox', `${cam.x} ${cam.y} ${r.width / cam.z} ${r.height / cam.z}`); }
function fit(){
  const r = svg.getBoundingClientRect(); if (!C.parts.length || !r.width) { view(); return; }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  C.parts.forEach(p => { const s = spec(p); x0 = Math.min(x0, p.x - 70); y0 = Math.min(y0, p.y - 20); x1 = Math.max(x1, p.x + s.w + 60); y1 = Math.max(y1, p.y + s.h + 40); });
  cam.z = Math.max(Math.min(r.width / (x1 - x0), r.height / (y1 - y0), 1.6), .4);
  const vw = r.width / cam.z, vh = r.height / cam.z;
  cam.x = vw >= x1 - x0 ? (x0 + x1) / 2 - vw / 2 : x0; cam.y = vh >= y1 - y0 ? (y0 + y1) / 2 - vh / 2 : y0; view();
}
// ---------- truth table ----------
let ttOn = true;
function table(){
  if (!ttOn) return;
  const ins = C.parts.filter(p => p.t === 'IN').sort((a, b) => a.lab.localeCompare(b.lab, 'en', {numeric: true}));
  const outs = C.parts.filter(p => p.t === 'OUT').sort((a, b) => a.lab.localeCompare(b.lab, 'en', {numeric: true}));
  const ex = $('#texp'), tb = $('#ttab'), sq = $('#tseq'), clocked = hasSeq() || C.parts.some(p => p.t === 'CLK');
  sq.hidden = !clocked;
  if (clocked) sq.innerHTML = `<div style="display:flex;align-items:center;gap:8px;justify-content:space-between"><b>Timing diagram</b><button class="btn sm" id="cwclr">Clear</button></div>${waveSvg() || '<span class="mut">Tap CLK or an input to start.</span>'}<div class="mut" style="font-size:12px;margin-top:4px">Flip-flops change on the rising edge (0 → 1) of their clock. The table below uses the states they hold now.</div>`;
  if (!ins.length || !outs.length){ ex.innerHTML = '<span class="mut">Add IN inputs and OUT outputs to get the truth table and expressions.</span>'; tb.innerHTML = ''; return; }
  if (ins.length > 10){ ex.innerHTML = '<span class="mut">The truth table supports up to 10 inputs.</span>'; tb.innerHTML = ''; return; }
  const n = ins.length, rows = [], ones = outs.map(() => []);
  for (let m = 0; m < (1 << n); m++){
    const over = {}; ins.forEach((p, i) => { over[p.id] = (m >> (n - 1 - i)) & 1; });
    const V = simulate(over), o = outs.map(p => V[p.id]);
    o.forEach((b, j) => { if (b) ones[j].push(m); });
    rows.push({m, i: ins.map(p => over[p.id]), o});
  }
  const names = ins.map(p => p.lab);
  ex.innerHTML = outs.map((p, j) => `<div><b>${esc(p.lab)}</b> = ${esc(n <= 8 ? EC.logic.sop(n, ones[j], [], names).expr : '…')}<br><span class="mut">Σm(${ones[j].length > 64 ? ones[j].length + ' minterms' : ones[j].join(', ') || '—'})</span></div>`).join('');
  const cur = ins.reduce((s, p, i) => s | ((p.v | 0) << (n - 1 - i)), 0);
  tb.innerHTML = `<table class="t" style="width:100%"><thead><tr><th>#</th>${ins.map(p => `<th>${esc(p.lab)}</th>`).join('')}${outs.map(p => `<th style="color:var(--acc)">${esc(p.lab)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="${r.m === cur ? 'cur' : ''}" data-m="${r.m}"><td class="mut">${r.m}</td>${r.i.map(b => `<td>${b}</td>`).join('')}${r.o.map(b => `<td><b>${b}</b></td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const cr = tb.querySelector('tr.cur'); if (cr && cr.scrollIntoView) cr.scrollIntoView({block: 'nearest'});
}
EC.share.bar($('#tt'), () => [$('#texp'), $('#ttab')], 'Logic circuit: truth table and expressions', () => { const q = svg.cloneNode(true), b = gw.getBBox(), g = gp.getBBox(), x = Math.min(b.x, g.x) - 20, y = Math.min(b.y, g.y) - 20, w = Math.max(b.x + b.width, g.x + g.width) - x + 20, h = Math.max(b.y + b.height, g.y + g.height) - y + 20; q.querySelectorAll('.hit,#ctmp,rect[fill^=url]').forEach(n => n.remove()); q.setAttribute('viewBox', `${x} ${y} ${w} ${h}`); q.removeAttribute('style'); q.setAttribute('width', Math.min(w, 700)); return q.outerHTML; });
$('#ttab').addEventListener('click', e => { // tap a row to apply those inputs
  const r = e.target.closest('tr[data-m]'); if (!r) return;
  const ins = C.parts.filter(p => p.t === 'IN').sort((a, b) => a.lab.localeCompare(b.lab, 'en', {numeric: true})), n = ins.length, m = +r.dataset.m;
  ins.forEach((p, i) => { p.v = (m >> (n - 1 - i)) & 1; }); save(); render();
});
$('#tseq').addEventListener('click', e => { if (e.target.closest('#cwclr')){ wave = []; render(); } });
// ---------- gate delays ----------
const DNAME = {NOT: 'NOT', AND: 'AND', OR: 'OR', XOR: 'XOR', NAND: 'NAND', NOR: 'NOR', XNOR: 'XNOR', FF: 'Flip-flop, clock → Q', LAT: 'Latch', setup: 'Set-up time, D before the clock'};
let dly = Object.assign({}, EC.lseq.DELAY, EC.store.get('circuit.delay', {})), dflip = null;
const ns = x => (+x.toFixed(2)) + ' ns';
function delays(){
  const box = $('#tdlb'); if (!$('#tdly').open) return;
  const N = net(), used = [...new Set(N.gates.map(g => g.t))]; if (!N.outs.length || !N.gates.length){ box.innerHTML = '<p class="mut">Add gates and at least one OUT.</p>'; return; }
  if (used.includes('FF')) used.push('setup');
  const T = EC.lseq.timing(N, dly), cnt = {}, nm = {}, g = id => N.gates.find(q => q.id === id);
  N.inIds.forEach((id, i) => { nm[id] = N.ins[i]; }); N.gates.forEach(q => { const k = q.t === 'FF' ? 'FF' : q.t; cnt[k] = (cnt[k] || 0) + 1; nm[q.id] = q.t === 'FF' || q.t === 'LAT' ? `${q.note || k} (Q)` : k + cnt[k]; });
  const P = p => p.map(id => esc(nm[id] || '')).join(' → '), sum = p => p.map(g).filter(Boolean).map(q => +dly[q.t]);
  let h = `<div class="dlin">${used.map(t => `<label>${DNAME[t]}<input class="inp" type="number" min="0" step="any" data-d="${t}" value="${dly[t]}" aria-label="${DNAME[t]} delay in ns"></label>`).join('')}</div><div class="mut" style="font-size:12px">ns, typical for 74HC at 5 V. Type the values of your data sheet to change them. XNOR is an XOR and a NOT.</div>`;
  h += `<table class="t"><thead><tr><th>Output</th><th>Slowest path</th><th>Delay</th></tr></thead><tbody>${T.outs.map(o => `<tr><td>${esc(o.lab)}</td><td>${o.path.length > 1 ? P(o.path) : 'no gate'}</td><td><b>${ns(o.t)}</b></td></tr>`).join('')}</tbody></table>`;
  if (T.crit && T.crit.t) h += `<p><b>Critical path</b> to ${esc(T.crit.lab)}: ${sum(T.crit.path).join(' + ')} = <b>${ns(T.crit.t)}</b>${N.gates.some(q => q.t === 'FF') ? '' : ` → new inputs at most every ${ns(T.crit.t)} (${+(1000 / T.crit.t).toPrecision(4)} MHz)`}</p>`;
  if (T.reg){ const f = T.reg, sk = f.comb + dly.setup - f.need; h += `<p><b>Highest clock</b>: ${P(f.path)}<br>T ≥ t<sub>path</sub> + t<sub>su</sub>${sk ? ' − clock delay' : ''} = ${+f.comb.toFixed(2)} + ${dly.setup}${sk ? ' − ' + +sk.toFixed(2) : ''} = <b>${ns(f.need)}</b> → f<sub>max</sub> = <b>${+(T.fmax / 1e6).toPrecision(4)} MHz</b></p>`; }
  if (T.loop) h += '<p class="mut">The drawing has a loop of gates: its delay is counted once around.</p>';
  if (N.inIds.length){
    if (!N.inIds.includes(dflip)) dflip = N.clk[0] || N.inIds[0];
    const F = flat('ff'), V0 = simFlat(F), R = EC.lseq.ripple(N, V0, {[dflip]: V0[dflip] ? 0 : 1}, dly);
    const rows = [[dflip, nm[dflip]], ...N.outs.map(o => [o.src, o.lab])].filter(r => r[0] != null), t1 = Math.max(R.end * 1.15, 10), lw = 56, w = 300, rh = 26, x = t => lw + 14 + t / t1 * w;
    const gl = N.outs.filter(o => o.src != null && R.glitch(o.src));
    h += `<p><label>Flip <select class="inp" id="dlf">${N.inIds.map(id => `<option value="${id}"${id === dflip ? ' selected' : ''}>${esc(nm[id])} ${V0[id] ? '1 → 0' : '0 → 1'}</option>`).join('')}</select></label> from the inputs set now:</p><svg class="dlw" viewBox="0 0 ${lw + w + 20} ${rows.length * rh + 22}" role="img" aria-label="Signals after the input changes">${rows.map(([id, lab], r) => { const y = b => r * rh + (b ? 6 : rh - 4); let b = V0[id] | 0, d = `M${lw} ${y(b)}`; (R.W[id] || []).forEach(([t, v2]) => { d += `H${x(t)}V${y(v2)}`; }); return `<text x="${lw - 6}" y="${r * rh + rh / 2 + 5}" text-anchor="end">${esc(lab)}</text><path d="${d}H${lw + w + 18}" class="${r ? 'o' : 'i'}"/>`; }).join('')}${[0, .25, .5, .75, 1].map(k => `<text x="${x(k * t1)}" y="${rows.length * rh + 16}" text-anchor="middle" class="ax">${+(k * t1).toFixed(0)}</text>`).join('')}</svg>`;
    h += R.osc ? '<p><b>It never settles</b>: the loop of gates oscillates.</p>' : gl.length ? gl.map(o => { const W = R.W[o.src], back = W.length % 2 === 0; return `<p><b>Glitch on ${esc(o.lab)}</b>: it changes ${W.length} times${back ? ', although its final value is the same (static hazard)' : ' before it settles (dynamic hazard)'}. The first pulse lasts ${ns(W[1][0] - W[0][0])}.</p>`; }).join('') : `<p class="mut">No glitch: every output changes at most once. All settled after ${ns(R.end)}.</p>`;
  }
  box.innerHTML = h;
}
$('#tdly').addEventListener('toggle', delays);
$('#tdly').addEventListener('change', e => {
  const d = e.target.dataset.d; if (d){ const x = parseFloat(e.target.value); if (isFinite(x) && x >= 0){ dly[d] = x; EC.store.set('circuit.delay', dly); } }
  else if (e.target.id === 'dlf') dflip = +e.target.value; else return;
  delays();
});
// ---------- interaction ----------
const world = e => { const r = svg.getBoundingClientRect(); return {x: cam.x + (e.clientX - r.left) / cam.z, y: cam.y + (e.clientY - r.top) / cam.z}; };
function pinAt(pt, kind){
  let best = null; const lim = 14 / Math.min(cam.z, 1.2);
  for (const p of C.parts) for (const q of pins(p)){ if (kind && q.k !== kind) continue; const d = Math.hypot(q.x - pt.x, q.y - pt.y); if (d < lim && (!best || d < best.d)) best = {d, p, q}; }
  return best;
}
function nextLabel(t){
  const used = new Set(C.parts.map(p => p.lab));
  if (t === 'IN'){ for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(c)) return c; }
  if (t === 'CLK'){ if (!used.has('CLK')) return 'CLK'; for (let i = 2; ; i++) if (!used.has('CLK' + i)) return 'CLK' + i; }
  for (let i = 1; ; i++) if (!used.has('Y' + i)) return 'Y' + i;
}
const ptrs = new Map(); let drag = null, pinch = null;
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (ptrs.size === 2){ const [a, b] = [...ptrs.values()]; pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cx: cam.x, cy: cam.y}; drag = null; tmp.setAttribute('d', ''); return; }
  const pt = world(e);
  if (arm){ addPart(arm, pt); setArm(null); return; }
  const pn = pinAt(pt);
  if (pn){ drag = {k: 'wire', from: pn}; return; }
  const g = e.target.closest('[data-p]'), w = e.target.closest('[data-w]');
  if (g){ const p = part(+g.dataset.p); sel = {k: 'p', id: p.id}; drag = {k: 'move', p, ox: pt.x - p.x, oy: pt.y - p.y, sx: e.clientX, sy: e.clientY, moved: false}; flash(p.id, false); return; }
  if (w){ sel = {k: 'w', id: +w.dataset.w}; render(); return; }
  sel = null; render();
  drag = {k: 'pan', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y};
});
svg.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pinch && ptrs.size === 2){
    const [a, b] = [...ptrs.values()], r = svg.getBoundingClientRect(), z = Math.min(Math.max(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, .25), 4);
    const wx = pinch.cx + (pinch.mx - r.left) / pinch.z, wy = pinch.cy + (pinch.my - r.top) / pinch.z;
    cam.z = z; cam.x = wx - (pinch.mx - r.left) / z; cam.y = wy - (pinch.my - r.top) / z; view(); return;
  }
  if (!drag) return;
  if (drag.k === 'pan'){ cam.x = drag.cx - (e.clientX - drag.sx) / cam.z; cam.y = drag.cy - (e.clientY - drag.sy) / cam.z; view(); }
  else if (drag.k === 'move'){
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) drag.moved = true;
    if (drag.moved){ const pt = world(e); drag.p.x = Math.round((pt.x - drag.ox) / G) * G; drag.p.y = Math.round((pt.y - drag.oy) / G) * G; render(); }
  } else if (drag.k === 'wire'){ const pt = world(e), q = drag.from.q; tmp.setAttribute('d', `M${q.x} ${q.y}L${pt.x} ${pt.y}`); }
});
const up = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
  if (!drag) return;
  if (drag.k === 'move'){ if (!drag.moved && (drag.p.t === 'IN' || drag.p.t === 'CLK')){ drag.p.v = (drag.p.v | 0) ^ 1; } save(); render(); }
  if (drag.k === 'wire'){
    tmp.setAttribute('d', '');
    const to = pinAt(world(e), drag.from.q.k === 'o' ? 'i' : 'o');
    if (to && to.p.id !== drag.from.p.id){
      const [o, i] = drag.from.q.k === 'o' ? [drag.from, to] : [to, drag.from];
      C.wires = C.wires.filter(w => !(w.b === i.p.id && w.p === i.q.n));
      C.wires.push({id: nid++, a: o.p.id, o: o.q.n, b: i.p.id, p: i.q.n}); save(); render();
    }
  }
  drag = null;
};
svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(), pt = world(e); cam.z = Math.min(Math.max(cam.z * Math.exp(-e.deltaY * .0015), .25), 4); cam.x = pt.x - (e.clientX - r.left) / cam.z; cam.y = pt.y - (e.clientY - r.top) / cam.z; view(); }, {passive: false});
function setArm(t){ arm = t; v.querySelectorAll('.pal').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); svg.style.cursor = t ? 'crosshair' : ''; }
// a new part ignites with a chime; selecting one later ignites silently
function addPart(t, pt){
  const T = spec({t}), p = {id: nid++, t, x: Math.round((pt.x - T.w / 2) / G) * G, y: Math.round((pt.y - T.h / 2) / G) * G, lab: (t === 'IN' || t === 'OUT' || t === 'CLK') ? nextLabel(t) : '', v: 0};
  C.parts.push(p); sel = {k: 'p', id: p.id}; save(); flash(p.id, true);
}
function flash(id, sound){ EC.fx.ignite(null, {key: 'c' + id, sound}); render(); const el = gp.querySelector(`[data-p="${id}"]`); if (el) EC.fx.burst(el); }
const bar = v.querySelector('.ctool');
bar.addEventListener('click', e => { const b = e.target.closest('.pal'); if (b && EC.fx.clickOk(bar)) setArm(arm === b.dataset.t ? null : b.dataset.t); });
// press a part in the bar and drag it straight onto the canvas
EC.fx.palette(bar, {target: svg, move(){}, drop(t, e){ setArm(null); addPart(t, world(e)); }, cancel(){}});
v.querySelector('.ccats').addEventListener('click', e => {
  const b = e.target.closest('[data-cat]'); if (!b) return;
  cat = b.dataset.cat; EC.store.set('circuit.cat', cat);
  v.querySelectorAll('.ccats [data-cat]').forEach(q => q.setAttribute('aria-pressed', q.dataset.cat === cat));
  bar.innerHTML = palHtml(); setArm(null); bar.scrollLeft = 0;
});
function del(){
  if (!sel) return;
  if (sel.k === 'p'){ C.parts = C.parts.filter(p => p.id !== sel.id); C.wires = C.wires.filter(w => w.a !== sel.id && w.b !== sel.id); }
  else C.wires = C.wires.filter(w => w.id !== sel.id);
  sel = null; save(); render(); EC.toast('Deleted', 'Undo', () => H.undo(), 3500);
}
$('#cdel').addEventListener('click', del);
$('#cundo').addEventListener('click', () => H.undo());
$('#credo').addEventListener('click', () => H.redo());
document.addEventListener('keydown', e => {
  if (!v.classList.contains('act') || e.target.matches('input,textarea,select')) return;
  if (e.key === 'Delete' || e.key === 'Backspace') del();
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')){ e.preventDefault(); e.shiftKey ? H.redo() : H.undo(); }
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')){ e.preventDefault(); H.redo(); }
});
$('#cfit').addEventListener('click', fit);
$('#cclr').addEventListener('click', () => { if (!C.parts.length && !C.wires.length) return; C = {parts: [], wires: []}; sel = null; wave = []; save(); render(); EC.toast('Circuit cleared', 'Undo', () => H.undo()); });
$('#cpre').addEventListener('change', e => { if (!e.target.value) return; const had = C.parts.length; C = preset(e.target.value); reId(); sel = null; wave = []; save(); render(); fit(); e.target.value = ''; if (had) EC.toast('Example loaded', 'Undo', () => H.undo()); });
$('#ctt').addEventListener('click', e => { ttOn = !ttOn; e.currentTarget.setAttribute('aria-pressed', ttOn); $('#tt').classList.toggle('hide', !ttOn); if (ttOn) table(); requestAnimationFrame(view); });
$('#clabi').addEventListener('input', e => { const p = sel && part(sel.id); if (!p) return; const s = e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 6); if (s) { p.lab = s; save(true); render(); } });
$('#cnini').addEventListener('change', e => {
  const p = sel && part(sel.id); if (!p || !DEF[p.t].gate) return;
  p.n = +e.target.value; C.wires = C.wires.filter(w => !(w.b === p.id && w.p >= p.n)); save(); render();
});
// the clock: every CLK flips twice a second while ▶ Clock is on (only while this screen is open)
let tick = null;
function clock(on){
  if (tick){ clearInterval(tick); tick = null; }
  $('#cclk').setAttribute('aria-pressed', !!on); $('#cclk').textContent = on ? '⏸ Clock' : '▶ Clock';
  if (!on){ EC.store.set('circuit', C); return; }
  if (!C.parts.some(p => p.t === 'CLK')){ const r = svg.getBoundingClientRect(); addPart('CLK', {x: cam.x + 80, y: cam.y + r.height / cam.z - 80}); }
  tick = setInterval(() => { if (!v.classList.contains('act')) return; C.parts.forEach(p => { if (p.t === 'CLK') p.v = (p.v | 0) ^ 1; }); render(); }, 500);
}
$('#cclk').addEventListener('click', () => clock(!tick));
const ro = new ResizeObserver(view); ro.observe(svg);

// ---------- presets ----------
function preset(k){
  let id = 1; const P = [], W = [];
  const add = (t, x, y, lab = '', n) => { const p = {id: id++, t, x, y, lab, v: 0}; if (n) p.n = n; P.push(p); return p.id; };
  const w = (a, b, p = 0, o = 0) => W.push({id: 1000 + W.length, a, o, b, p});
  if (k === 'pg' || k === 'pgc'){
    const A = add('IN', 40, 40, 'A'), B = add('IN', 40, 120, 'B'), Cc = add('IN', 40, 200, 'C'), D = add('IN', 40, 280, 'D');
    const x1 = add('XOR', 200, 40), x2 = add('XOR', 340, 100), x3 = add('XOR', 480, 160);
    w(A, x1, 0); w(B, x1, 1); w(x1, x2, 0); w(Cc, x2, 1); w(x2, x3, 0); w(D, x3, 1);
    if (k === 'pg'){ const P1 = add('OUT', 640, 170, 'P'); w(x3, P1); }
    else {
      // sender: P makes the number of 1s even. Receiver: Pr is the parity bit that arrived; ERROR = A⊕B⊕C⊕D⊕Pr
      const P1 = add('OUT', 640, 170, 'P'), Pr = add('IN', 40, 660, 'Pr'); w(x3, P1);
      const y1 = add('XOR', 200, 460), y2 = add('XOR', 320, 520), y3 = add('XOR', 440, 580), y4 = add('XOR', 720, 520);
      w(A, y1, 0); w(B, y1, 1); w(y1, y2, 0); w(Cc, y2, 1); w(y2, y3, 0); w(D, y3, 1); w(y3, y4, 1); w(Pr, y4, 0);
      const er = add('OUT', 880, 530, 'ERROR'), nt = add('NOT', 860, 620), ok = add('OUT', 1000, 620, 'OK');
      w(y4, er); w(y4, nt); w(nt, ok);
    }
  } else if (k === 'ha'){
    const A = add('IN', 40, 60, 'A'), B = add('IN', 40, 160, 'B'), x = add('XOR', 220, 40), a = add('AND', 220, 160);
    const S = add('OUT', 380, 50, 'S'), Co = add('OUT', 380, 170, 'Cout'); w(A, x, 0); w(B, x, 1); w(A, a, 0); w(B, a, 1); w(x, S); w(a, Co);
  } else if (k === 'fa'){
    const A = add('IN', 40, 40, 'A'), B = add('IN', 40, 120, 'B'), Ci = add('IN', 40, 240, 'Cin');
    const x1 = add('XOR', 200, 40), x2 = add('XOR', 360, 100), a1 = add('AND', 200, 300), a2 = add('AND', 360, 200), o = add('OR', 520, 260);
    const S = add('OUT', 520, 110, 'S'), Co = add('OUT', 680, 270, 'Cout');
    w(A, x1, 0); w(B, x1, 1); w(x1, x2, 0); w(Ci, x2, 1); w(x2, S); w(A, a1, 0); w(B, a1, 1); w(x1, a2, 0); w(Ci, a2, 1); w(a2, o, 0); w(a1, o, 1); w(o, Co);
  } else if (k === 'mux'){
    const I0 = add('IN', 40, 40, 'I0'), I1 = add('IN', 40, 200, 'I1'), S = add('IN', 40, 320, 'S');
    const n = add('NOT', 160, 120), a0 = add('AND', 320, 40), a1 = add('AND', 320, 200), o = add('OR', 480, 120), Y = add('OUT', 640, 130, 'Y');
    w(S, n); w(I0, a0, 0); w(n, a0, 1); w(I1, a1, 0); w(S, a1, 1); w(a0, o, 0); w(a1, o, 1); w(o, Y);
  } else if (k === 'haz'){
    // Y = AB + A'C with B = C = 1: when A falls, the NOT is late and Y drops for a moment
    const A = add('IN', 40, 60, 'A'), B = add('IN', 40, 0, 'B'), Cc = add('IN', 40, 220, 'C'), n = add('NOT', 160, 140), a1 = add('AND', 300, 20), a2 = add('AND', 300, 160), o = add('OR', 460, 90), Y = add('OUT', 600, 100, 'Y');
    w(B, a1, 0); w(A, a1, 1); w(A, n); w(n, a2, 0); w(Cc, a2, 1); w(a1, o, 0); w(a2, o, 1); w(o, Y); P.forEach(p => { if (p.t === 'IN') p.v = 1; });
  } else if (k === 'dec'){
    const A1 = add('IN', 40, 40, 'A1'), A0 = add('IN', 40, 100, 'A0'), d = add('DEC2', 180, 20);
    w(A1, d, 0); w(A0, d, 1); [0, 1, 2, 3].forEach(i => w(d, add('OUT', 380, 40 + i * 60, 'D' + i), 0, i));
  } else if (k === 'add4'){
    const ad = add('ADD4', 240, 20), lab = ['A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0'];
    lab.forEach((l, i) => w(add('IN', 40, 20 + i * 50, l), ad, i));
    ['S3', 'S2', 'S1', 'S0', 'Cout'].forEach((l, i) => w(ad, add('OUT', 460, 20 + i * 50, l), 0, i));
    const hx = add('HEX', 460, 280); [0, 1, 2, 3].forEach(i => w(ad, hx, i, i));
  } else if (k === 'seg'){
    const dc = add('BCD7', 220, 40);
    ['D', 'C', 'B', 'A'].forEach((l, i) => w(add('IN', 40, 40 + i * 60, l), dc, i));
    const sg = add('SEG7', 420, 40); for (let i = 0; i < 7; i++) w(dc, sg, i, i);
  } else if (k === 'dff' || k === 'jk'){
    const jk = k === 'jk', ff = add(jk ? 'JKFF' : 'DFF', 240, 40);
    if (jk){ w(add('IN', 40, 40, 'J'), ff, 0); w(add('IN', 40, 100, 'K'), ff, 1); w(add('CLK', 40, 180, 'CLK'), ff, 2); }
    else { w(add('IN', 40, 60, 'D'), ff, 0); w(add('CLK', 40, 140, 'CLK'), ff, 1); }
    w(ff, add('OUT', 420, 60, 'Q'), 0, 0); w(ff, add('OUT', 420, 140, 'Qn'), 0, 1);
  } else if (k === 'cnt'){
    const c = add('CNT4', 220, 40), ck = add('CLK', 40, 80, 'CLK'), cl = add('IN', 40, 160, 'CLR');
    w(ck, c, 1); w(cl, c, 2);
    ['Q3', 'Q2', 'Q1', 'Q0', 'CO'].forEach((l, i) => w(c, add('OUT', 420, 20 + i * 50, l), 0, i));
    const hx = add('HEX', 560, 40); [0, 1, 2, 3].forEach(i => w(c, hx, i, i));
  } else if (k === 'ripple'){
    // T flip-flops with T = 1; each Q' clocks the next one, so Q0..Q3 count up
    const one = add('C1', 40, 40), ck = add('CLK', 40, 140, 'CLK'); let clk = ck, ko = 0; const qs = [];
    for (let i = 0; i < 4; i++){ const f = add('TFF', 160 + i * 160, 100); w(one, f, 0); w(clk, f, 1, ko); clk = f; ko = 1; qs.push(f); }
    qs.forEach((f, i) => w(f, add('OUT', 200 + i * 160, 280, 'Q' + i), 0, 0));
  } else if (k === 'shift'){
    const sr = add('SHR4', 220, 40); w(add('IN', 40, 40, 'SIN'), sr, 0); w(add('CLK', 40, 100, 'CLK'), sr, 1); w(add('IN', 40, 160, 'CLR'), sr, 2);
    ['Q3', 'Q2', 'Q1', 'Q0'].forEach((l, i) => w(sr, add('OUT', 420, 40 + i * 50, l), 0, i));
  }
  W.forEach((x, i) => x.id = 1000 + i);
  return {parts: P, wires: W};
}
const byName = (a, b) => (a.lab || '').localeCompare(b.lab || '', 'en', {numeric: true});
// the drawing as a net for js/logicseq.js and js/devcalc.js
function net(){
  const F = flat('ff'), src = {}; F.wires.forEach(w => { (src[w.b] = src[w.b] || [])[w.p] = w.a; });
  const ins = F.parts.filter(p => p.t === 'IN').sort(byName), outs = F.parts.filter(p => p.t === 'OUT').sort(byName), S = id => src[id] || [];
  return {ins: ins.map(p => p.lab), inIds: ins.map(p => p.id), clk: ins.filter(p => p.clk).map(p => p.id), vals: Object.fromEntries(ins.map(p => [p.id, p.v])), outs: outs.map(p => ({lab: p.lab, src: S(p.id)[0]})),
    gates: F.parts.filter(p => p.t !== 'IN' && p.t !== 'OUT').map(p => ({id: p.id, t: p.t, a: S(p.id)[0], b: S(p.id)[1], c: S(p.id)[2], st: p.st | 0, note: p.note}))};
}
$('#c3d').onclick = () => EC.logic3d && EC.logic3d.show();
$('#cbb').onclick = () => EC.bb2d && EC.bb2d.open();
$('#cino').onclick = () => EC.logic3d && EC.logic3d.toArduino();
EC.circuit = {TYPES, DEF, spec, pins, wpoints, flat, net, delays, hasSeq,
  // a run of its own from power-on: call it with {id: 0|1} again and again
  stepper(){ const mem = {}; return over => run(over, false, mem).V; },
  toggle(id){ const p = part(id); if (!p || (p.t !== 'IN' && p.t !== 'CLK')) return; p.v = p.v ? 0 : 1; EC.store.set('circuit', C); render(); },
  show(){ view(); if (!this.fitted){ this.fitted = true; fit(); } render(); },
  // sim / flat: the circuit as plain gates (part ids of IN, OUT and 2-input gates are kept); run: the full simulator
  sim: over => simFlat(flat(), over), run: over => run(over, false), get: () => C, load: k => { C = preset(k); reId(); wave = []; render(); fit(); }, clock,
  set: c => { C = c; reId(); sel = null; save(); render(); requestAnimationFrame(fit); }};
render();
})();
