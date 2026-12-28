/* Logic → breadboard (2D): the drawing from the Logic screen built with real chips only, no Arduino.
   An MB102 power module feeds the rails, a DIP switch with 10 kΩ pull-downs gives the inputs, 74HC chips do the gates,
   LEDs with 330 Ω show the outputs. A guide goes step by step (Next / Back / Show all) and marks the holes of each step. */
(function(){
'use strict';
const {$, esc} = EC;
const host = $('#v-circuit'); if (!host) return;

const {CHIPOF, PINNAMES, PER, GPINS, HOLDS} = EC.lseq;
const SIGCOL = ['#1e88e5', '#43a047', '#f9a825', '#8e24aa', '#00897b', '#ef6c00', '#d81b60', '#6d4c41', '#3949ab', '#7cb342', '#00acc1', '#5e35b1'];
const RED = '#d32f2f', BLK = '#263238';
const railHas = r => r % 6 !== 1;   // rails come in groups of five with a gap

/* ---------- the layout: which part goes in which hole, and the wires ---------- */
function plan(C){
  C = C || EC.circuit.flat();
  const ins = C.parts.filter(p => p.t === 'IN').sort((a, b) => a.y - b.y || a.x - b.x);
  const outs = C.parts.filter(p => p.t === 'OUT').sort((a, b) => a.y - b.y || a.x - b.x);
  const gates = C.parts.filter(p => p.t !== 'IN' && p.t !== 'OUT');
  if (!ins.length || !outs.length) throw new Error('Add inputs and outputs to the circuit first');
  const src = {}; C.wires.forEach(w => { (src[w.b] = src[w.b] || [])[w.p] = w.a; });
  const gcnt = {}, gname = {}; gates.forEach(g => { gcnt[g.t] = (gcnt[g.t] || 0) + 1; gname[g.id] = g.t + gcnt[g.t]; });
  const lab = (p, i, d) => String(p.lab || d + (i + 1));
  const sigName = {}; ins.forEach((p, i) => { sigName[p.id] = lab(p, i, 'IN'); }); Object.assign(sigName, gname);
  // each gate is one gate of a chip; an XNOR is an XOR and then a NOT
  const slots = [];
  gates.forEach(g => {
    const s = src[g.id] || [];
    if (g.t === 'XNOR'){ sigName[g.id + '~'] = gname[g.id] + '′'; slots.push({kind: 'XOR', from: [s[0], s[1]], sig: g.id + '~', g}); slots.push({kind: 'NOT', from: [g.id + '~'], sig: g.id, g}); }
    else if (g.t === 'FF') slots.push({kind: 'FF', from: [0, 1, 2].map(k => s[k]), sig: g.id, g});
    else slots.push({kind: g.t, from: g.t === 'NOT' ? [s[0]] : [s[0], s[1]], sig: g.id, g});
  });
  const chips = [];
  for (const k of ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'NOT', 'FF']){
    const ss = slots.filter(s => s.kind === k), per = PER(k);
    for (let i = 0; i < ss.length; i += per) chips.push({kind: k, chip: CHIPOF[k], gates: ss.slice(i, i + per)});
  }
  // rows from the top: power module, DIP switch, chips, LEDs
  let row = 4;
  const sw = ins.map(p => ({p, r: row++}));
  row += 2;
  chips.forEach(ch => { ch.r = row; row += 9; });
  const led = outs.map(p => { const r = row; row += 3; return {p, r}; });
  const N = row + 1 <= 30 ? 30 : row + 1 <= 63 ? 63 : row + 1;
  const occ = new Set(), take = id => { occ.add(id); return id; };
  const free = (side, r) => { const L = side === 'L' ? 'dcba' : 'ghij'; for (const c of L) if (!occ.has(c + r)) return take(c + r); return null; };
  const rail = (k, r) => { for (let d = 0; d < N; d++) for (const q of [r + d, r - d]) if (q >= 2 && q <= N && railHas(q) && !occ.has(k + q)) return take(k + q); return null; };
  const parts = [], wires = [], steps = [];
  const step = (t, d) => steps.push({t, d}) - 1;
  const H = id => `<b class="bh">${holeName(id)}</b>`;
  // 0: what you need
  const bom = [`${N > 63 ? 'Two breadboards' : N > 30 ? 'A full breadboard (830 holes)' : 'A half breadboard (400 holes)'}`, 'MB102 power module + a 6.5–12 V adapter (or USB)',
    ...Object.entries(chips.reduce((m, c) => (m[c.chip + ' (' + (c.kind === 'FF' ? 'D flip-flop' : c.kind) + ')'] = (m[c.chip + ' (' + (c.kind === 'FF' ? 'D flip-flop' : c.kind) + ')'] || 0) + 1, m), {})).map(([k, n]) => `${n} × ${k}`),
    `A ${ins.length}-way DIP switch`, `${ins.length} × 10 kΩ resistor (brown black orange)`, `${outs.length} × LED`, `${outs.length} × 330 Ω resistor (orange orange brown)`, 'Jumper wires'];
  step('What you need', `<ul>${bom.map(x => `<li>${esc(x)}</li>`).join('')}</ul>No Arduino: the chips do the logic and the power module gives them 5 V.`);
  // 1: power
  const s1 = step('Power module on the rails', `Push the MB102 into the top end of the board, its pins in both rails. Set both of its jumpers to <b>5V</b>. Now every <b class="rp">+</b> rail is 5 V and every <b class="rn">−</b> rail is ground (0 V).`);
  parts.push({t: 'psu', step: s1});
  // 2: the DIP switch, 3: pull-downs, 4: its wires to +
  const r0 = sw[0].r, r1 = sw[sw.length - 1].r;
  const s2 = step('DIP switch across the middle', `Put the ${ins.length}-way DIP switch across the channel: its left pins in ${H('e' + r0)}…${H('e' + r1)}, its right pins in ${H('f' + r0)}…${H('f' + r1)}, the <b>ON</b> side to the right. Switch ${sw.map(({p}, i) => `${i + 1} is <b>${esc(lab(p, i, 'IN'))}</b>`).join(', ')}.`);
  sw.forEach(({r}) => { take('e' + r); take('f' + r); });
  parts.push({t: 'dip', r0, n: ins.length, ids: ins.map(p => p.id), step: s2});
  const s3 = step('Pull-down resistors (10 kΩ)', '');
  const pd = sw.map(({p, r}, i) => { take('a' + r); const g = rail('ln', r); parts.push({t: 'res', a: g, b: 'a' + r, ohm: '10k', step: s3}); return `${H(g)} → ${H('a' + r)} <span class="bsig">${esc(lab(p, i, 'IN'))}</span>`; });
  steps[s3].d = `One 10 kΩ from the left <b class="rn">−</b> rail to each switch row, so an input is a clean 0 while its switch is off:<ul>${pd.map(x => `<li>${x}</li>`).join('')}</ul>`;
  const s4 = step('Switches to +5 V', '');
  const sv = sw.map(({r}) => { take('j' + r); const v = rail('rp', r); wires.push({a: 'j' + r, b: v, c: RED, step: s4}); return `${H('j' + r)} → ${H(v)}`; });
  steps[s4].d = `A short red wire from the right side of each switch to the right <b class="rp">+</b> rail. ON joins it to the left side: that row becomes 1 (5 V).<ul>${sv.map(x => `<li>${x}</li>`).join('')}</ul>`;
  const at = {}, sink = [];
  sw.forEach(({p, r}, i) => { at[p.id] = {side: 'L', r, what: `switch ${i + 1} (${esc(lab(p, i, 'IN'))})`}; });
  // the chips and their power
  chips.forEach((ch, i) => {
    const nm = PINNAMES(ch.kind), r = ch.r, pin = n => nm.indexOf(n) + 1;
    const hole = n => n <= 7 ? 'e' + (r + n - 1) : 'f' + (r + 14 - n);
    for (let n = 1; n <= 14; n++) take(hole(n));
    ch.n = i + 1; ch.names = nm;
    const st = step(`Chip ${i + 1}: ${ch.chip} (${ch.kind === 'FF' ? 'D flip-flop' : ch.kind})`, '');
    parts.push({t: 'ic', r, chip: ch.chip, kind: ch.kind, n: i + 1, names: nm, gates: ch.gates.map(s => s.g), step: st});
    const v = 'j' + r, vr = rail('rp', r), g = 'a' + (r + 6), gr = rail('ln', r + 6); take(v); take(g);
    wires.push({a: v, b: vr, c: RED, step: st}); wires.push({a: g, b: gr, c: BLK, step: st});
    steps[st].d = `Push the ${ch.chip} across the channel with its notch (the half-moon) to the top: pin 1 in ${H(hole(1))}, pins 1–7 down the left, pins 8–14 up the right (pin 14 in ${H(hole(14))}). Then its power, or it does nothing:<ul><li>pin 14 VCC: ${H(v)} → ${H(vr)}</li><li>pin 7 GND: ${H(g)} → ${H(gr)}</li></ul>It holds ${HOLDS(ch.kind)}; ${ch.gates.length} ${ch.gates.length === 1 ? 'is' : 'are'} used: ${ch.gates.map((s, j) => `gate ${j + 1} = <b>${esc(sigName[s.sig])}</b>`).join(', ')}.`;
    ch.gates.forEach((s, j) => {
      const n = j + 1, GP = GPINS(ch.kind), y = pin(n + GP.out), a = pin(n + GP.in[0]), b = GP.in[1] ? pin(n + GP.in[1]) : 0;
      const side = q => q <= 7 ? 'L' : 'R', rowOf = q => q <= 7 ? r + q - 1 : r + 14 - q;
      at[s.sig] = {side: side(y), r: rowOf(y), what: `${ch.chip} #${i + 1} pin ${y} (${n}${GP.out})`};
      sink.push({sig: s.from[0], side: side(a), r: rowOf(a), what: `${ch.chip} #${i + 1} pin ${a} (${n}${GP.in[0]})`});
      if (b) sink.push({sig: s.from[1], side: side(b), r: rowOf(b), what: `${ch.chip} #${i + 1} pin ${b} (${n}${GP.in[1]})`});
      if (ch.kind === 'FF'){ // preset is never used and an unused clear must be 1
        const cl = pin(n + 'CLR′'), pr = pin(n + 'PRE′'), tie = [[pr, n + 'PRE′']];
        if (s.from[2] != null) sink.push({sig: s.from[2], side: side(cl), r: rowOf(cl), what: `${ch.chip} #${i + 1} pin ${cl} (${n}CLR′)`}); else tie.push([cl, n + 'CLR′']);
        steps[st].d += (j ? ' ' : '<br>') + tie.map(([q, nm2]) => { const h = free(side(q), rowOf(q)), rl = rail(side(q) === 'L' ? 'lp' : 'rp', rowOf(q)); wires.push({a: h, b: rl, c: RED, step: st}); return `Pin ${q} (${nm2}) to +5 V: ${H(h)} → ${H(rl)}.`; }).join(' ');
      }
    });
  });
  // the LEDs (placed now so their holes are known; shown in their own steps after the signal wires)
  const ledSt = [];
  led.forEach(({p, r}, i) => { ['i' + r, 'i' + (r + 1), 'j' + (r + 1)].forEach(take); sink.push({sig: (src[p.id] || [])[0], side: 'R', r, what: `LED ${esc(lab(p, i, 'OUT'))}`}); });
  // the signal wires: a chain from where each signal is made to every pin it goes to
  let ci = 0; const open = [];
  const order = [...ins.map(p => p.id), ...slots.map(s => s.sig)];
  order.forEach(sig => {
    const from = at[sig], to = sink.filter(k => k.sig === sig).sort((a, b) => a.r - b.r);
    if (!from || !to.length) return;
    const st = step(`Wire ${sigName[sig]}`, ''), c = SIGCOL[ci++ % SIGCOL.length], L = [];
    const pts = [from, ...to];
    for (let k = 1; k < pts.length; k++){
      const a = free(pts[k - 1].side, pts[k - 1].r), b = free(pts[k].side, pts[k].r);
      if (!a || !b){ open.push(pts[k].what); continue; }
      wires.push({a, b, c, sig: sigName[sig], step: st}); L.push(`${H(a)} → ${H(b)} <span class="bsig">${pts[k].what}</span>`);
    }
    steps[st].d = `Signal <b>${esc(sigName[sig])}</b> comes out of ${from.what}. Wire it to:<ul>${L.map(x => `<li>${x}</li>`).join('')}</ul>${pts.length > 2 ? 'Each wire starts in the row the last one ended in: a row of five holes is one connection.' : ''}`;
  });
  sink.filter(k => k.sig == null).forEach(k => open.push(k.what));
  led.forEach(({p, r}, i) => {
    const st = step(`Output ${lab(p, i, 'OUT')}: LED + 330 Ω`, '');
    const g = rail('rn', r + 1);
    parts.push({t: 'led', a: 'i' + r, k: 'i' + (r + 1), id: p.id, n: i, step: st});
    parts.push({t: 'res', a: 'j' + (r + 1), b: g, ohm: '330', step: st});
    steps[st].d = `LED long leg (+) in ${H('i' + r)}, short leg in ${H('i' + (r + 1))}; a 330 Ω from ${H('j' + (r + 1))} to the right <b class="rn">−</b> rail ${H(g)}. The wire into row ${r} brings <b>${esc(lab(p, i, 'OUT'))}</b>: the LED is on when it is 1.`;
    ledSt.push(st);
  });
  steps.push({t: 'Power on and test', d: `Plug in the power module and press its switch. Flip the DIP switches and check each line of the truth table: the LEDs must match it.${open.length ? ` <b>Open in the drawing:</b> ${open.join(', ')}. On a real chip an open input floats: tie it to ground.` : ''} If nothing lights, check pin 14 and pin 7 of each chip first.${C.seq ? ' Flip-flops wake up in a random state: use the clear input, or clock the circuit until it reaches a state you know. A DIP switch bounces, so one flip can count as several clock pulses; a debounced button or a 555 timer makes a clean clock.' : ''}`});
  const R = {N, parts, wires, steps, ins, outs, sigName, chips: chips.map(c => c.chip)};
  const V = verify(R), last = steps[steps.length - 1];
  last.d += V.ok ? `<p class="b2ok">✓ Wiring checked: these holes and wires ${C.seq ? `do the same as your drawing over ${V.rows} input and clock changes` : `give the same ${V.rows}-line truth table as your drawing`}.</p>` : `<p class="b2bad">✗ ${esc(V.power.concat(V.bad).slice(0, 4).join(' · '))}</p>`;
  R.check = V;
  return R;
}

// check the wiring on its own: nets from the holes and wires, the chips worked out from them, against the drawing's truth table
function verify(PL){
  const strip = id => { const m = /^(lp|ln|rp|rn|[a-j])(\d+)$/.exec(id); if (!m) return id; const k = m[1]; return k.length === 2 ? (k[1] === 'p' ? '+' : '-') : ('abcde'.includes(k) ? 'L' : 'R') + m[2]; };
  const ins = PL.ins, bad = [], power = [];
  const make = on => {
    const par = new Map(), f = x => { if (!par.has(x)) par.set(x, x); while (par.get(x) !== x) x = par.get(x); return x; }, u = (a, b) => par.set(f(a), f(b));
    PL.wires.forEach(w => u(strip(w.a), strip(w.b)));
    PL.parts.filter(p => p.t === 'dip').forEach(p => p.ids.forEach((id, i) => { if (on[id]) u('L' + (p.r0 + i), 'R' + (p.r0 + i)); }));
    return f;
  };
  const chips = PL.parts.filter(p => p.t === 'ic'), leds = PL.parts.filter(p => p.t === 'led');
  { const f = make({}); chips.forEach(p => { if (f('R' + p.r) !== f('+')) power.push(`IC${p.n} pin 14 is not on +5 V`); if (f('L' + (p.r + 6)) !== f('-')) power.push(`IC${p.n} pin 7 is not on ground`); }); }
  const FN = {AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b, NAND: (a, b) => (a & b) ^ 1, NOR: (a, b) => (a | b) ^ 1, NOT: a => a ^ 1};
  // a circuit with memory is checked over a long run of single input changes (every other one a clock edge), chips and drawing side by side
  const seq = chips.some(p => (p.gates || []).some(g => g.ref)), st = seq ? EC.circuit.stepper() : null, MEM = {}, clk = ins.filter(p => p.clk), rows = seq ? 160 : 1 << ins.length, cur0 = {}; let rs = 12345; const rnd = n => (rs = (rs * 1103515245 + 12345) & 0x7fffffff, (rs >> 8) % n);
  if (seq){ ins.forEach(p => { cur0[p.id] = 0; }); chips.forEach(p => p.gates.forEach((g, i) => { if (g.ref) MEM[p.n + ':' + (i + 1)] = {q: g.t === 'FF' ? 0 : g.ref[1] ? 1 : 0, ff: g.t === 'FF', pc: null}; })); }
  for (let m = 0; m < rows; m++){
    const on = {}; ins.forEach((p, i) => { on[p.id] = (m >> (ins.length - 1 - i)) & 1; });
    if (seq){ if (m){ const p = m % 2 && clk.length ? clk[rnd(clk.length)] : ins[rnd(ins.length)]; cur0[p.id] ^= 1; } Object.assign(on, cur0); }
    const f = make(on), LV = new Map([[f('+'), 1], [f('-'), 0]]);
    const pinStrip = (p, n) => f(n <= 7 ? 'L' + (p.r + n - 1) : 'R' + (p.r + 14 - n));
    let hold = seq;   // stored bits wait until the gates around them have settled
    for (let pass = 0; pass < 400; pass++){
      let ch = false;
      for (const p of chips){
        for (let g = 1; g <= PER(p.kind); g++){
          const pin = nm => p.names.indexOf(g + nm) + 1, lv = n => LV.get(pinStrip(p, n)) || 0, M = MEM[p.n + ':' + g];
          if (p.kind === 'FF' && !M) continue;
          if (M && M.ff && !hold && !lv(pin('CLR′'))) M.q = 0;
          const y = pinStrip(p, pin(p.kind === 'FF' ? 'Q' : 'Y')), out = M && (M.ff || hold) ? M.q : p.kind === 'NOT' ? FN.NOT(lv(pin('A'))) : FN[p.kind](lv(pin('A')), lv(pin('B')));
          if (M && !M.ff && !hold) M.q = out;
          if (y === f('+') || y === f('-')) continue;
          if (LV.get(y) !== out){ LV.set(y, out); ch = true; }
        }
      }
      if (ch) continue;
      if (hold){ hold = false; continue; }
      if (!seq) break;
      const fire = [];
      chips.filter(p => p.kind === 'FF').forEach(p => { for (let g = 1; g <= 2; g++){ const M = MEM[p.n + ':' + g]; if (!M) continue; const lv = nm => LV.get(pinStrip(p, p.names.indexOf(g + nm) + 1)) || 0, c = lv('CLK'); if (c && M.pc === 0 && lv('CLR′') && lv('PRE′')) fire.push([M, lv('D')]); M.pc = c; } });
      if (!fire.length) break; fire.forEach(([M, d]) => { M.q = d; });
    }
    const want = seq ? st(on) : EC.circuit.sim(on);
    leds.forEach(l => { const got = LV.get(f(strip(l.a))) || 0; if (got !== (want[l.id] ? 1 : 0)) bad.push(`${ins.map(p => on[p.id]).join('')}: LED ${l.n + 1} is ${got}, should be ${want[l.id] ? 1 : 0}`); });
  }
  return {ok: !bad.length && !power.length, bad, power, rows};
}
const holeName = id => { const m = /^(lp|ln|rp|rn)(\d+)$/.exec(id); return m ? `${m[1][1] === 'p' ? '+' : '−'} ${m[1][0] === 'l' ? 'left' : 'right'} ${m[2]}` : id; };

/* ---------- drawing ---------- */
const G = 22, X = {lp: 30, ln: 54, a: 96, b: 118, c: 140, d: 162, e: 184, f: 250, g: 272, h: 294, i: 316, j: 338, rp: 380, rn: 404}, W = 434, TOP = 108;
const Y = r => TOP + r * G;
function xy(id){ const m = /^(lp|ln|rp|rn|[a-j])(\d+)$/.exec(id); return m ? [X[m[1]], Y(+m[2])] : [0, 0]; }

const box = document.createElement('div');
box.className = 'bb2'; box.hidden = true;
box.innerHTML = `<div class="l3bar"><b>Breadboard · chips only</b><span class="l3hint">Click the DIP switches to flip the inputs · Next shows the next step</span>
 <button class="btn sm" id="b2zoom" aria-label="Zoom" title="Bigger or smaller">Zoom</button><button class="btn sm" id="b2three" title="The same chips on a 3D breadboard">3D</button><button class="btn sm" id="b2x" aria-label="Close the breadboard">Close</button></div>
 <div class="b2main"><div class="b2board" id="b2board"></div><aside class="b2side" id="b2side"></aside></div>`;
host.appendChild(box);
const boardEl = box.querySelector('#b2board'), side = box.querySelector('#b2side');
let PL = null, cur = 0, all = false, zoom = 1, isOpen = false;

function svg(){
  const {N, parts, wires} = PL, V = EC.circuit.sim(), C = EC.circuit.flat();
  const vis = o => all || o.step <= cur, now = o => !all && o.step === cur;
  const hi = new Set();
  const H = [];
  const h = (s) => H.push(s);
  const HT = TOP + (N + 1) * G + 10;
  h(`<svg viewBox="0 0 ${W} ${HT}" width="${W * zoom}" height="${HT * zoom}" class="b2svg" role="img" aria-label="Breadboard with the circuit">`);
  h(`<defs><filter id="b2glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter></defs>`);
  h(`<rect x="8" y="${TOP - 4}" width="${W - 16}" height="${(N + 0.6) * G}" rx="12" class="b2bb"/>`);
  h(`<rect x="${(X.e + X.f) / 2 - 9}" y="${TOP + 6}" width="18" height="${(N - 0.2) * G}" rx="9" class="b2ch"/>`);
  // rails
  [['lp', RED], ['ln', '#1565c0'], ['rp', RED], ['rn', '#1565c0']].forEach(([k, c]) => { const x = X[k] + (k[0] === 'l' ? (k[1] === 'p' ? -11 : 11) : (k[1] === 'p' ? -11 : 11)); h(`<line x1="${x}" y1="${Y(1) - 8}" x2="${x}" y2="${Y(N) + 8}" stroke="${c}" stroke-width="2"/>`); });
  h(`<text x="${X.lp}" y="${TOP + 4}" class="b2rl rp">+</text><text x="${X.ln}" y="${TOP + 4}" class="b2rl rn">−</text><text x="${X.rp}" y="${TOP + 4}" class="b2rl rp">+</text><text x="${X.rn}" y="${TOP + 4}" class="b2rl rn">−</text>`);
  for (const c of 'abcdefghij') h(`<text x="${X[c]}" y="${TOP + 4}" class="b2cl">${c}</text>`);
  for (let r = 1; r <= N; r++){
    const y = Y(r);
    h(`<text x="75" y="${y + 4}" class="b2rn">${r}</text><text x="359" y="${y + 4}" class="b2rn">${r}</text>`);
    for (const c of 'abcdefghij') h(`<rect class="b2h" x="${X[c] - 4.5}" y="${y - 4.5}" width="9" height="9" rx="2" data-h="${c}${r}"><title>${c}${r}</title></rect>`);
    if (railHas(r)) for (const k of ['lp', 'ln', 'rp', 'rn']) h(`<rect class="b2h" x="${X[k] - 4.5}" y="${y - 4.5}" width="9" height="9" rx="2"><title>${holeName(k + r)}</title></rect>`);
  }
  const ring = id => hi.add(id);
  const halo = (d) => h(`<path d="${d}" class="b2halo"/>`);
  // parts
  for (const p of parts){
    if (!vis(p)) continue;
    const n = now(p);
    if (p.t === 'psu'){
      const y0 = TOP - 100;
      if (n) h(`<rect x="2" y="${y0 - 6}" width="${W - 4}" height="104" rx="14" class="b2halo2"/>`);
      h(`<g class="b2psu"><rect x="10" y="${y0}" width="${W - 20}" height="92" rx="8" fill="#1b5e20"/><rect x="${W / 2 - 34}" y="${y0 + 10}" width="68" height="34" rx="4" fill="#212121"/><circle cx="${W / 2 - 60}" cy="${y0 + 27}" r="10" fill="#9e9e9e"/><rect x="${W / 2 + 46}" y="${y0 + 16}" width="22" height="22" rx="3" fill="#eceff1"/>`);
      h(`<text x="${W / 2}" y="${y0 + 64}" class="b2psut">MB102 · 5V</text><text x="${W / 2}" y="${y0 + 82}" class="b2psus">feeds both rails · jumpers on 5V</text>`);
      [['lp', 'ln'], ['rp', 'rn']].forEach(ks => ks.forEach(k => { h(`<rect x="${X[k] - 3}" y="${y0 + 92}" width="6" height="${TOP - y0 - 92 + G * 2 - 4}" fill="#b0bec5"/>`); if (n) ring(k + 2); }));
      [['lp', '+'], ['ln', '−'], ['rp', '+'], ['rn', '−']].forEach(([k, s]) => h(`<text x="${X[k]}" y="${y0 + 22}" class="b2psup">${s}</text>`));
      h(`</g>`);
    } else if (p.t === 'dip'){
      const yA = Y(p.r0) - 10, yB = Y(p.r0 + p.n - 1) + 10, x0 = X.e - 2, x1 = X.f + 2;
      if (n) h(`<rect x="${x0 - 8}" y="${yA - 8}" width="${x1 - x0 + 16}" height="${yB - yA + 16}" rx="10" class="b2halo2"/>`);
      h(`<rect x="${x0}" y="${yA}" width="${x1 - x0}" height="${yB - yA}" rx="5" fill="#b71c1c"/><text x="${x1 - 4}" y="${yA - 4}" class="b2on">ON →</text>`);
      p.ids.forEach((id, i) => {
        const y = Y(p.r0 + i), on = (C.parts.find(q => q.id === id) || {}).v ? 1 : 0;
        h(`<g class="b2sw" data-in="${id}" role="switch" aria-checked="${!!on}" tabindex="0" aria-label="Switch ${i + 1}"><rect x="${X.e + 12}" y="${y - 7}" width="42" height="14" rx="3" fill="#5d1010"/><rect x="${on ? X.e + 32 : X.e + 14}" y="${y - 5.5}" width="20" height="11" rx="2" fill="#fafafa"/><title>${esc(PL.sigName[id])}: ${on ? 'ON (1)' : 'OFF (0)'} · click to flip</title></g>`);
        if (n){ ring('e' + (p.r0 + i)); ring('f' + (p.r0 + i)); }
      });
    } else if (p.t === 'ic'){
      const yA = Y(p.r) - 11, yB = Y(p.r + 6) + 11, x0 = X.e + 7, x1 = X.f - 7;
      if (n) h(`<rect x="${x0 - 14}" y="${yA - 8}" width="${x1 - x0 + 28}" height="${yB - yA + 16}" rx="10" class="b2halo2"/>`);
      for (let k = 0; k < 7; k++){ h(`<rect x="${X.e - 1}" y="${Y(p.r + k) - 2}" width="9" height="4" fill="#cfd8dc"/><rect x="${X.f - 8}" y="${Y(p.r + k) - 2}" width="9" height="4" fill="#cfd8dc"/>`); }
      h(`<rect x="${x0}" y="${yA}" width="${x1 - x0}" height="${yB - yA}" rx="4" fill="#2b2b2b"/><path d="M${(x0 + x1) / 2 - 7} ${yA} a7 7 0 0 0 14 0" fill="#111"/>`);
      for (let k = 1; k <= 7; k++){ h(`<text x="${x0 + 9}" y="${Y(p.r + k - 1) + 3.5}" class="b2pn"><title>pin ${k} · ${p.names[k - 1]}</title>${k}</text><text x="${x1 - 9}" y="${Y(p.r + k - 1) + 3.5}" class="b2pn"><title>pin ${15 - k} · ${p.names[14 - k]}</title>${15 - k}</text>`); }
      h(`<text transform="translate(${(x0 + x1) / 2 + 4} ${(yA + yB) / 2}) rotate(90)" class="b2ic">IC${p.n} · ${p.chip}</text>`);
      if (n) for (let k = 0; k < 7; k++){ ring('e' + (p.r + k)); ring('f' + (p.r + k)); }
    } else if (p.t === 'res'){
      const [ax, ay] = xy(p.a), [bx, by] = xy(p.b), mx = (ax + bx) / 2, my = (ay + by) / 2, ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
      if (n){ halo(`M${ax} ${ay}L${bx} ${by}`); ring(p.a); ring(p.b); }
      const bands = p.ohm === '10k' ? ['#6d4c41', '#212121', '#ef6c00'] : ['#ef6c00', '#ef6c00', '#6d4c41'];
      h(`<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#90a4ae" stroke-width="2"/><g transform="translate(${mx} ${my}) rotate(${ang})"><rect x="-12" y="-5" width="24" height="10" rx="4" fill="#e6cfa0"/>${bands.map((c, i) => `<rect x="${-7 + i * 4.5}" y="-5" width="2.6" height="10" fill="${c}"/>`).join('')}<rect x="6" y="-5" width="2.6" height="10" fill="#c9a227"/><title>${p.ohm === '10k' ? '10 kΩ' : '330 Ω'}: ${holeName(p.a)} → ${holeName(p.b)}</title></g>`);
    } else if (p.t === 'led'){
      const [ax, ay] = xy(p.a), [, ky] = xy(p.k), lit = V[p.id] ? 1 : 0, cols = ['#e53935', '#43a047', '#fdd835', '#1e88e5', '#fafafa', '#fb8c00'], c = cols[p.n % cols.length];
      if (n){ halo(`M${ax} ${ay}L${ax} ${ky}`); ring(p.a); ring(p.k); }
      if (lit) h(`<circle cx="${ax + 14}" cy="${(ay + ky) / 2}" r="16" fill="${c}" opacity=".55" filter="url(#b2glow)"/>`);
      h(`<path d="M${ax} ${ay}H${ax + 8}M${ax} ${ky}H${ax + 8}" stroke="#90a4ae" stroke-width="2"/><circle cx="${ax + 14}" cy="${(ay + ky) / 2}" r="9" fill="${c}" opacity="${lit ? 1 : .45}" stroke="#0006"/><text x="${ax + 30}" y="${(ay + ky) / 2 + 4}" class="b2led">${esc(PL.outs.find(q => q.id === p.id).lab || 'OUT')}=${lit}</text>`);
    }
  }
  // wires: a curve from hole to hole, its signal name on it
  for (const w of wires){
    if (!vis(w)) continue;
    const [ax, ay] = xy(w.a), [bx, by] = xy(w.b), dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    const bend = Math.min(46, 8 + L * .16), nx = -dy / L, ny = dx / L, sgn = (ax + bx) / 2 < W / 2 ? -1 : 1, s = (Math.abs(dx) < 4 ? sgn : (nx * sgn >= 0 ? 1 : -1));
    const cx = (ax + bx) / 2 + nx * bend * s, cy = (ay + by) / 2 + ny * bend * s, d = `M${ax} ${ay}Q${cx} ${cy} ${bx} ${by}`;
    if (now(w)){ halo(d); ring(w.a); ring(w.b); }
    h(`<path d="${d}" class="b2w" stroke="${w.c}"><title>${holeName(w.a)} → ${holeName(w.b)}${w.sig ? ' · ' + esc(w.sig) : ''}</title></path><circle cx="${ax}" cy="${ay}" r="3" fill="${w.c}"/><circle cx="${bx}" cy="${by}" r="3" fill="${w.c}"/>`);
    if (w.sig){ const mx = .25 * ax + .5 * cx + .25 * bx, my = .25 * ay + .5 * cy + .25 * by; h(`<g class="b2tag"><rect x="${mx - 4 - w.sig.length * 3.3}" y="${my - 7}" width="${8 + w.sig.length * 6.6}" height="14" rx="7" fill="${w.c}"/><text x="${mx}" y="${my + 3.5}">${esc(w.sig)}</text></g>`); }
  }
  for (const id of hi){ const [x, y] = xy(id); h(`<circle cx="${x}" cy="${y}" r="8" class="b2ring"/>`); }
  h('</svg>');
  return H.join('');
}
function panel(){
  const st = PL.steps[cur], last = PL.steps.length - 1, C = EC.circuit.flat();
  const ins = PL.ins, outs = PL.outs;
  let tt = '';
  if (ins.length <= 5){
    const now = ins.map(p => (C.parts.find(q => q.id === p.id) || {}).v ? 1 : 0).join('');
    const rows = [];
    for (let m = 0; m < 1 << ins.length; m++){
      const over = {}; ins.forEach((p, i) => { over[p.id] = (m >> (ins.length - 1 - i)) & 1; });
      const V = EC.circuit.sim(over), key = ins.map(p => over[p.id]).join('');
      rows.push(`<tr${key === now ? ' class="on"' : ''}>${ins.map(p => `<td>${over[p.id]}</td>`).join('')}<td class="sep"></td>${outs.map(p => `<td>${V[p.id] ? 1 : 0}</td>`).join('')}</tr>`);
    }
    tt = `<details class="b2tt" open><summary>${C.seq ? 'Outputs for each switch setting, with what the flip-flops hold now' : 'Truth table (the row of the switches is lit)'}</summary><table><tr>${ins.map((p, i) => `<th>${esc(p.lab || 'IN' + (i + 1))}</th>`).join('')}<th class="sep"></th>${outs.map((p, i) => `<th>${esc(p.lab || 'OUT' + (i + 1))}</th>`).join('')}</tr>${rows.join('')}</table></details>`;
  }
  side.innerHTML = `<div class="b2k">Step ${cur} of ${last}${all ? ' · showing all' : ''}</div><div class="b2t" id="b2t" role="heading" aria-level="3">${esc(st.t)}</div><div class="b2d">${st.d}</div>
  <div class="b2nav"><button class="btn sm" id="b2prev"${cur ? '' : ' disabled'}>Back</button><button class="btn sm pri" id="b2next"${cur < last ? '' : ' disabled'}>Next</button><button class="btn sm" id="b2all" aria-pressed="${all}">${all ? 'Step by step' : 'Show all'}</button></div>
  <ol class="b2steps" start="0">${PL.steps.map((s, i) => `<li${i === cur ? ' class="cur"' : i < cur ? ' class="done"' : ''}><button data-s="${i}">${esc(s.t)}</button></li>`).join('')}</ol>${tt}`;
}
function draw(scroll){
  const st = side.scrollTop; boardEl.innerHTML = svg(); panel(); side.scrollTop = scroll ? 0 : st;
  if (scroll){ const r = boardEl.querySelector('.b2ring, .b2halo2'); if (r) r.scrollIntoView({block: 'center', inline: 'nearest'}); }
}
function go(n){ cur = Math.max(0, Math.min(PL.steps.length - 1, n)); all = false; draw(true); }
side.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'b2prev') go(cur - 1); else if (b.id === 'b2next') go(cur + 1);
  else if (b.id === 'b2all'){ all = !all; draw(false); }
  else if (b.dataset.s) go(+b.dataset.s);
});
const flip = g => { EC.circuit.toggle(+g.dataset.in); };
boardEl.addEventListener('click', e => { const g = e.target.closest('.b2sw'); if (g) flip(g); });
boardEl.addEventListener('keydown', e => { const g = e.target.closest('.b2sw'); if (g && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); flip(g); } });
box.querySelector('#b2x').onclick = close;
box.querySelector('#b2zoom').onclick = () => { zoom = zoom >= 1.6 ? .8 : zoom + .4; draw(false); };
box.querySelector('#b2three').onclick = () => { close(); EC.logic3d && EC.logic3d.toBreadboard(); };
box.addEventListener('keydown', e => { if (e.target.closest('input,select,textarea')) return; if (e.key === 'ArrowRight' || e.key === 'PageDown') go(cur + 1); else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(cur - 1); else if (e.key === 'Escape') close(); });
function open(){
  try { PL = plan(); } catch (e){ EC.toast && EC.toast(e.message); return false; }
  cur = 0; all = false; isOpen = true; box.hidden = false;
  zoom = Math.max(.7, Math.min(1.4, (host.clientWidth > 900 ? host.clientWidth - 380 : host.clientWidth - 24) / W));
  draw(false); boardEl.scrollTop = 0; box.querySelector('#b2next') && box.querySelector('#b2next').focus();
  return true;
}
function close(){ isOpen = false; box.hidden = true; }
EC.bb2d = {sync(){ if (isOpen) draw(false); }, open, close, plan, go, verify, get cur(){ return cur; }, get open_(){ return isOpen; }, get plan_(){ return PL; }, xy};
})();
