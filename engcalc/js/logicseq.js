/* Logic circuits with memory: the drawing as gates + D flip-flops + latches, turned into Verilog, VHDL, C and Arduino code,
   and the delay of every path (critical path, highest clock, glitches). Pure functions, no page needed.
   net: {ins:[label], inIds:[id], clk:[id], outs:[{lab, src}], gates:[{id, t, a, b, c, st, note}]}
   t: NOT AND OR XOR NAND NOR XNOR · FF (a = D, b = clock, c = clear, active high) · LAT (a = set, b = reset; reset wins) */
(function(){
'use strict';
const NODE = typeof module !== 'undefined' && module.exports;
const FN = {NOT: a => a ^ 1, AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b, NAND: (a, b) => (a & b) ^ 1, NOR: (a, b) => (a | b) ^ 1, XNOR: (a, b) => (a ^ b) ^ 1};
const isMem = g => g.t === 'FF' || g.t === 'LAT';
const hasMem = net => net.gates.some(isMem);

/* gates in the order their inputs are ready; what a flip-flop or latch holds counts as ready */
function order(net){
  const byId = {}, st = {}, out = []; let loop = false; net.gates.forEach(g => { byId[g.id] = g; });
  const visit = id => { const g = byId[id]; if (!g || isMem(g) || st[id] === 2) return; if (st[id] === 1){ loop = true; return; } st[id] = 1; visit(g.a); visit(g.b); st[id] = 2; out.push(g); };
  net.gates.forEach(g => visit(g.id));
  return {gates: out, ffs: net.gates.filter(g => g.t === 'FF'), lats: net.gates.filter(g => g.t === 'LAT'), loop};
}
const passes = (net, O) => Math.min(60, (O.loop ? O.gates.length : 0) + O.lats.length + O.ffs.filter(f => f.c != null).length + 1);

/* a simulator that keeps its state between calls: step({id: 0|1}) -> values of every signal */
function machine(net){
  const O = order(net), V = {}, last = {}, P = passes(net, O); let first = true; const v = id => id == null ? 0 : V[id] | 0;
  net.gates.forEach(g => { V[g.id] = isMem(g) ? g.st | 0 : 0; });
  return ins => {
    Object.assign(V, ins);
    for (let round = 0; round < 40; round++){
      for (let p = 0; p < P + 1; p++){
        O.gates.forEach(g => { V[g.id] = FN[g.t](v(g.a), v(g.b)); });
        O.lats.forEach(g => { V[g.id] = v(g.b) ? 0 : v(g.a) ? 1 : v(g.id); });
        const clr = O.ffs.filter(f => v(f.c)); clr.forEach(f => { V[f.id] = 0; });
      }
      O.gates.forEach(g => { V[g.id] = FN[g.t](v(g.a), v(g.b)); });
      const fire = O.ffs.filter(f => !first && v(f.b) && !last[f.id]).map(f => [f.id, v(f.a)]);
      O.ffs.forEach(f => { last[f.id] = v(f.b); }); first = false;
      if (!fire.length) break;
      fire.forEach(([id, d]) => { V[id] = d; });
    }
    return Object.assign({}, V);
  };
}

/* the test run every exported program prints: each setting of the other inputs, with clock pulses */
function plan(net){
  const byId = {}; net.gates.forEach(g => { byId[g.id] = g; });
  let clk = net.inIds.filter(id => (net.clk || []).includes(id));
  if (!clk.length) clk = net.inIds.filter(id => net.gates.some(g => g.t === 'FF' && g.b === id));
  const rest = net.inIds.filter(id => !clk.includes(id)), k = rest.length > 5 ? 0 : rest.length;
  return {clk, rest, fixed: rest.length > 5, combos: 1 << k, pulses: clk.length ? (k <= 1 ? 16 : 4) : 0, twice: !clk.length};
}
function trace(net){
  const T = plan(net), m = machine(net), rows = [], I = {}; net.inIds.forEach(id => { I[id] = 0; });
  const show = () => { const V = m(I); rows.push([...net.inIds.map(id => I[id]), ...net.outs.map(o => o.src == null ? 0 : V[o.src] | 0)].join(' ')); };
  for (let c = 0; c < T.combos * (T.twice ? 2 : 1); c++){
    if (!T.fixed) T.rest.forEach((id, i) => { I[id] = (c >> (T.rest.length - 1 - i)) & 1; }); else T.rest.forEach((id, i) => { I[id] = (net.vals || {})[id] | 0; });
    show();
    for (let p = 0; p < T.pulses; p++) for (const b of [1, 0]){ T.clk.forEach(id => { I[id] = b; }); show(); }
  }
  return rows;
}

const OPC = {AND: '&&', OR: '||', XOR: '!=', NAND: '&&', NOR: '||', XNOR: '=='}, NEG = {NAND: 1, NOR: 1};
const cx = (g, s) => g.t === 'NOT' ? `!${s(g.a)}` : NEG[g.t] ? `!(${s(g.a)} ${OPC[g.t]} ${s(g.b)})` : `${s(g.a)} ${OPC[g.t]} ${s(g.b)}`;
/* the body shared by the C program and the Arduino sketch. s(id) is the name of a signal. */
function cBody(net, s, ind){
  const O = order(net), P = passes(net, O), L = [], decl = [], clocks = [...new Set(O.ffs.map(f => f.b).filter(b => b != null))];
  const add = (d, t) => L.push(ind + '  '.repeat(d) + t);
  O.ffs.forEach(f => decl.push(`bool ${s(f.id)} = ${f.st ? 'true' : 'false'};   // flip-flop${f.note ? ': ' + f.note : ''}`));
  O.lats.forEach(f => decl.push(`bool ${s(f.id)} = ${f.st ? 'true' : 'false'};   // latch${f.note ? ': ' + f.note : ''}`));
  if (O.gates.length) decl.push(`bool ${O.gates.map(g => s(g.id) + ' = false').join(', ')};   // gates`);
  if (clocks.length) decl.push(`bool ${clocks.map((_, i) => `last${i + 1} = false`).join(', ')}, started = false;   // clock levels seen last time`);
  const settle = d => {
    O.gates.forEach(g => add(d, `${s(g.id)} = ${cx(g, s)};   // ${g.t}`));
  };
  const all = d => {
    if (P > 1){
      add(d, `for (int pass = 0; pass < ${P + 1}; pass++) {   // until latches, clears and loops settle`); settle(d + 1);
      O.lats.forEach(g => add(d + 1, `${s(g.id)} = ${s(g.b)} ? false : (${s(g.a)} ? true : ${s(g.id)});   // latch: set, reset or hold`));
      const cl = O.ffs.filter(f => f.c != null), same = {};
      cl.forEach(f => { (same[f.c] = same[f.c] || []).push(f); }); const ks = Object.keys(same);
      ks.forEach((k, i) => add(d + 1, `bool clear${i + 1} = ${s(same[k][0].c)};`));
      ks.forEach((k, i) => add(d + 1, `if (clear${i + 1}) ${same[k].map(f => s(f.id)).join(' = ')} = false;   // clear works at once`));
      add(d, '}');
    }
    settle(d);
  };
  if (!clocks.length) all(0);
  else {
    add(0, 'for (int round = 0; round < 40; round++) {   // one flip-flop may clock the next'); all(1);
    clocks.forEach((c, i) => add(1, `bool edge${i + 1} = started && ${s(c)} && !last${i + 1};   last${i + 1} = ${s(c)};`));
    add(1, 'started = true;');
    add(1, `if (!(${clocks.map((_, i) => 'edge' + (i + 1)).join(' || ')})) break;`);
    const F = O.ffs.filter(f => f.b != null);
    F.forEach(f => add(1, `bool next_${s(f.id)} = edge${clocks.indexOf(f.b) + 1} ? ${s(f.a)} : ${s(f.id)};`));
    F.forEach(f => add(1, `${s(f.id)} = next_${s(f.id)};`));
    add(0, '}');
  }
  return {decl, body: L};
}

/* idents: devcalc's name cleaner, so names match the combinational export */
function code(net, L, idents, opt = {}){
  const insN = idents(net.ins), outN = idents(net.ins.concat(net.outs.map(o => o.lab))).slice(net.ins.length), used = new Set(insN.concat(outN).map(x => x.toLowerCase()));
  const nm = {}, name = opt.name ? idents([opt.name])[0] : 'circuit', O = order(net); net.inIds.forEach((id, i) => { nm[id] = insN[i]; });
  let nq = 0, ng = 0; net.gates.forEach(g => { let s = isMem(g) ? 'q' + nq++ : 'n' + ++ng; while (used.has(s)) s += '_x'; used.add(s); nm[g.id] = s; });
  const zero = {verilog: "1'b0", vhdl: "'0'", c: 'false'}[L], s = id => id == null ? zero : nm[id] || zero;
  const T = plan(net), rem = L === 'vhdl' ? '--' : '//', head = `${rem} Gates and flip-flops as drawn (made by JScalc). Flip-flops start at the value they hold now in the drawing.`;
  const note = g => g.note ? ': ' + g.note : '';
  if (L === 'verilog'){
    const op = {AND: '&', OR: '|', XOR: '^', NAND: '&', NOR: '|', XNOR: '^'}, ex = g => g.t === 'NOT' ? `~${s(g.a)}` : /^(NAND|NOR|XNOR)$/.test(g.t) ? `~(${s(g.a)} ${op[g.t]} ${s(g.b)})` : `${s(g.a)} ${op[g.t]} ${s(g.b)}`;
    const R = [head, `module ${name} (`, [...insN.map(x => `  input  wire ${x}`), ...outN.map(x => `  output wire ${x}`)].join(',\n'), ');'];
    O.ffs.concat(O.lats).forEach(g => R.push(`  reg ${s(g.id)} = 1'b${g.st ? 1 : 0};`));
    // a gate that makes a clock starts at its settled level, so switching on is not an edge
    const byId = {}, cone = new Set(); net.gates.forEach(g => { byId[g.id] = g; }); const mark = id => { const g = byId[id]; if (g && !isMem(g) && !cone.has(id)){ cone.add(id); mark(g.a); mark(g.b); } }; O.ffs.forEach(f => mark(f.b));
    const V0 = cone.size ? machine(net)(Object.fromEntries(net.inIds.map(id => [id, 0]))) : {}, plain = O.gates.filter(g => !cone.has(g.id));
    O.gates.filter(g => cone.has(g.id)).forEach(g => R.push(`  reg ${s(g.id)} = 1'b${V0[g.id]};`));
    if (plain.length) R.push(`  wire ${plain.map(g => s(g.id)).join(', ')};`);
    O.gates.forEach(g => R.push(cone.has(g.id) ? `  always @(${[...new Set([g.a, g.b].filter(x => x != null).map(s))].join(' or ') || '*'}) ${s(g.id)} = ${ex(g)};   // ${g.t}, part of a clock` : `  assign ${s(g.id)} = ${ex(g)};   // ${g.t}`));
    const grp = {}; O.ffs.filter(f => f.b != null).forEach(f => { const k = f.b + '|' + f.c; (grp[k] = grp[k] || []).push(f); });
    Object.values(grp).forEach(F => {
      const {b, c} = F[0]; R.push('', `  // ${F.length > 1 ? F.length + ' D flip-flops' : 'D flip-flop'}${[...new Set(F.map(f => (f.note || '').replace(/, bit \d$/, '')))].filter(Boolean).map((x, i) => (i ? ', ' : ': ') + x).join('')}`, `  always @(posedge ${s(b)}${c != null ? ` or posedge ${s(c)}` : ''})`);
      const q = F.map(f => `${s(f.id)} <= ${s(f.a)};`).join(' ');
      if (c != null) R.push(`    if (${s(c)}) begin ${F.map(f => `${s(f.id)} <= 1'b0;`).join(' ')} end`, `    else begin ${q} end`); else R.push(`    begin ${q} end`);
    });
    O.lats.forEach(g => R.push('', `  // latch${note(g)}`, `  always @(${s(g.a)} or ${s(g.b)})`, `    if (${s(g.b)}) ${s(g.id)} = 1'b0;`, `    else if (${s(g.a)}) ${s(g.id)} = 1'b1;`));
    R.push('', ...net.outs.map((o, j) => `  assign ${outN[j]} = ${s(o.src)};`), 'endmodule', '');
    if (opt.tb !== false){
      const rn = T.rest.map(id => nm[id]), cn = T.clk.map(id => nm[id]), k = rn.length, show = `$display("${[...insN, ...outN].map(() => '%b').join(' ')}", ${[...insN, ...outN].join(', ')});`;
      R.push(`// Testbench (iverilog -o tb ${name}.v && vvp tb)`, `module ${name}_tb;`, ...(insN.length ? [`  reg ${insN.map(x => x + " = 1'b0").join(', ')};`] : []), `  wire ${outN.join(', ')};`, '  integer c, p;',
        `  ${name} dut (${[...insN, ...outN].map(x => `.${x}(${x})`).join(', ')});`, '  initial begin', `    $display("${[...insN, ...outN].join(' ')}");`, `    for (c = 0; c < ${T.combos * (T.twice ? 2 : 1)}; c = c + 1) begin`,
        ...(k ? [T.fixed ? '      ' + T.rest.map(id => `${nm[id]} = 1'b${(net.vals || {})[id] | 0};`).join(' ') : `      {${rn.join(', ')}} = c;`] : []), `      #50 ${show}`,
        ...(cn.length ? [`      for (p = 0; p < ${T.pulses}; p = p + 1) begin`, `        ${cn.map(x => x + " = 1'b1;").join(' ')} #50 ${show}`, `        ${cn.map(x => x + " = 1'b0;").join(' ')} #50 ${show}`, '      end'] : []), '    end', '    $finish;', '  end', 'endmodule', '');
    }
    return R.join('\n');
  }
  if (L === 'vhdl'){
    const op = {AND: 'and', OR: 'or', XOR: 'xor', NAND: 'nand', NOR: 'nor', XNOR: 'xor'}, ex = g => g.t === 'NOT' ? `not ${s(g.a)}` : g.t === 'XNOR' ? `not (${s(g.a)} xor ${s(g.b)})` : `${s(g.a)} ${op[g.t]} ${s(g.b)}`;
    const R = [head, 'library ieee;', 'use ieee.std_logic_1164.all;', '', `entity ${name} is`, '  port (', [...insN.map(x => `    ${x} : in  std_logic`), ...outN.map(x => `    ${x} : out std_logic`)].join(';\n'), '  );', `end entity ${name};`, '', `architecture rtl of ${name} is`,
      ...O.ffs.concat(O.lats).map(g => `  signal ${s(g.id)} : std_logic := '${g.st ? 1 : 0}';`), ...(O.gates.length ? [`  signal ${O.gates.map(g => s(g.id)).join(', ')} : std_logic;`] : []), 'begin', ...O.gates.map(g => `  ${s(g.id)} <= ${ex(g)};   -- ${g.t}`)];
    O.ffs.filter(f => f.b != null).forEach(f => { R.push('', `  -- D flip-flop${note(f)}`, `  process (${[f.b, f.c].filter(x => x != null).map(s).join(', ')})`, '  begin');
      if (f.c != null) R.push(`    if ${s(f.c)} = '1' then ${s(f.id)} <= '0';`, `    elsif rising_edge(${s(f.b)}) then ${s(f.id)} <= ${s(f.a)};`); else R.push(`    if rising_edge(${s(f.b)}) then ${s(f.id)} <= ${s(f.a)};`);
      R.push('    end if;', '  end process;'); });
    O.lats.forEach(g => R.push('', `  -- latch${note(g)}`, `  process (${[...new Set([g.a, g.b].filter(x => x != null).map(s))].join(', ')})`, '  begin', `    if ${s(g.b)} = '1' then ${s(g.id)} <= '0';`, `    elsif ${s(g.a)} = '1' then ${s(g.id)} <= '1';`, '    end if;', '  end process;'));
    R.push('', ...net.outs.map((o, j) => `  ${outN[j]} <= ${s(o.src)};`), 'end architecture rtl;', '');
    return R.join('\n');
  }
  const B = cBody(net, s, '    '), args = [...insN.map(x => 'bool ' + x), ...outN.map(x => 'bool *' + x + '_out')].join(', ');
  const R = [head, '#include <stdbool.h>', '#include <stdio.h>', '', ...B.decl.map(x => 'static ' + x), '', '// call it every time an input changes', `void ${name}(${args})`, '{', ...B.body, ...net.outs.map((o, j) => `    *${outN[j]}_out = ${s(o.src)};`), '}', ''];
  if (opt.main !== false){
    const A = [...insN, ...outN.map(x => '&' + x)].join(', '), show = `${name}(${A}); printf("${[...insN, ...outN].map(() => '%d').join(' ')}\\n", ${[...insN, ...outN].join(', ')});`;
    R.push('int main(void)', '{', ...(insN.length ? [`    bool ${insN.map(x => x + ' = false').join(', ')};`] : []), `    bool ${outN.join(', ')};`, `    printf("${[...insN, ...outN].join(' ')}\\n");`, `    for (int c = 0; c < ${T.combos * (T.twice ? 2 : 1)}; c++) {`,
      ...T.rest.map((id, i) => `        ${nm[id]} = ${T.fixed ? ((net.vals || {})[id] ? 'true' : 'false') : `(c >> ${T.rest.length - 1 - i}) & 1`};`), `        ${show}`,
      ...(T.clk.length ? [`        for (int p = 0; p < ${T.pulses}; p++) {`, `            ${T.clk.map(id => nm[id] + ' = true;').join(' ')} ${show}`, `            ${T.clk.map(id => nm[id] + ' = false;').join(' ')} ${show}`, '        }'] : []), '    }', '    return 0;', '}', '');
  }
  return R.join('\n');
}

/* ---------- delays ---------- */
// typical 74HC delays at 5 V in ns; every number can be changed on the page. XNOR is built as XOR + NOT.
const DELAY = {NOT: 7, AND: 7, OR: 6, XOR: 11, NAND: 7, NOR: 7, XNOR: 18, FF: 14, LAT: 14, setup: 12};
function timing(net, D = DELAY){
  const byId = {}, arr = {}, from = {}, busy = {}; net.gates.forEach(g => { byId[g.id] = g; }); let loop = false;
  const at = id => {
    if (id == null || !byId[id]) return 0;
    if (id in arr) return arr[id]; if (busy[id]){ loop = true; return 0; } busy[id] = 1;
    const g = byId[id], list = g.t === 'FF' ? [g.b] : [g.a, g.b]; let best = 0, w = null;
    list.forEach(x => { if (x == null) return; const t = at(x); if (w === null || t > best){ best = t; w = x; } });
    busy[id] = 0; from[id] = w; return (arr[id] = best + (+D[g.t] || 0));
  };
  const path = id => { const p = [], seen = {}; while (id != null && !seen[id]){ seen[id] = 1; p.unshift(id); id = from[id]; } return p; };
  const outs = net.outs.map(o => ({lab: o.lab, t: at(o.src), path: path(o.src)}));
  const ffs = net.gates.filter(g => g.t === 'FF' && g.a != null && g.b != null).map(g => { const d = at(g.a), c = at(g.b); return {id: g.id, need: d + D.setup - c, path: path(g.a).concat(g.id), comb: d}; });
  // only paths that start at a flip-flop limit the clock
  const limited = ffs.filter(f => f.path.slice(0, -1).some(id => byId[id] && byId[id].t === 'FF')).sort((a, b) => b.need - a.need);
  const crit = outs.slice().sort((a, b) => b.t - a.t)[0] || null;
  return {outs, crit, reg: limited[0] || null, fmax: limited[0] && limited[0].need > 0 ? 1e9 / limited[0].need : null, loop};
}
/* what each signal does after the inputs in `change` move at t = 0; V0: settled values before. Every gate answers after its own delay. */
function ripple(net, V0, change, D = DELAY){
  const V = Object.assign({}, V0), fan = {}, W = {}, q = []; let seq = 0, stop = false;
  net.gates.forEach(g => [...new Set([g.a, g.b, g.c])].forEach(x => { if (x != null) (fan[x] = fan[x] || []).push(g); }));
  const v = id => id == null ? 0 : V[id] | 0, put = (t, id, b) => { let i = q.length; while (i && q[i - 1].t > t) i--; q.splice(i, 0, {t, id, b, n: seq++}); };
  Object.keys(change).forEach(id => put(0, +id, change[id] | 0));
  for (let n = 0; q.length; n++){
    if (n > 4000){ stop = true; break; }
    const t = q[0].t, moved = [], old = {};
    while (q.length && q[0].t === t){ const e = q.shift(); if (v(e.id) === e.b) continue; if (!(e.id in old)) old[e.id] = v(e.id); V[e.id] = e.b; (W[e.id] = W[e.id] || []).push([t, e.b]); moved.push(e.id); }
    const hit = new Set(); moved.forEach(id => (fan[id] || []).forEach(g => hit.add(g)));
    hit.forEach(g => {
      const d = +D[g.t] || 0;
      if (g.t === 'FF'){ if (v(g.c)) put(t + d, g.id, 0); else if (g.b != null && g.b in old && !old[g.b] && v(g.b)) put(t + d, g.id, g.a != null && g.a in old && old[g.a] !== v(g.a) ? old[g.a] : v(g.a)); }
      else if (g.t === 'LAT'){ if (v(g.b)) put(t + d, g.id, 0); else if (v(g.a)) put(t + d, g.id, 1); }
      else put(t + d, g.id, FN[g.t](v(g.a), v(g.b)));
    });
  }
  const end = Math.max(0, ...Object.values(W).map(w => w[w.length - 1][0]));
  return {W, V, end, osc: stop, glitch: id => (W[id] || []).length > 1};
}

/* ---------- 74HC chips ---------- */
const CHIPOF = {AND: '74HC08', OR: '74HC32', XOR: '74HC86', NAND: '74HC00', NOR: '74HC02', NOT: '74HC04', FF: '74HC74'};
const PINNAMES = t => t === 'FF' ? ['1CLR′', '1D', '1CLK', '1PRE′', '1Q', '1Q′', 'GND', '2Q′', '2Q', '2PRE′', '2CLK', '2D', '2CLR′', 'VCC']
  : t === 'NOT' ? ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC'] : t === 'NOR' ? ['1Y', '1A', '1B', '2Y', '2A', '2B', 'GND', '3A', '3B', '3Y', '4A', '4B', '4Y', 'VCC'] : ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC'];
const PER = t => t === 'NOT' ? 6 : t === 'FF' ? 2 : 4;
// pins of one gate of a chip: inputs in the order of its wires, and its output
const GPINS = t => t === 'FF' ? {in: ['D', 'CLK', 'CLR′'], out: 'Q'} : t === 'NOT' ? {in: ['A'], out: 'Y'} : {in: ['A', 'B'], out: 'Y'};
const HOLDS = t => t === 'FF' ? 'two D flip-flops' : t === 'NOT' ? 'six NOT gates' : `four ${t} gates`;

const X = {FN, isMem, hasMem, order, machine, plan, trace, cBody, code, DELAY, timing, ripple, CHIPOF, PINNAMES, PER, GPINS, HOLDS};
if (NODE) module.exports = X; else EC.lseq = X;
})();
