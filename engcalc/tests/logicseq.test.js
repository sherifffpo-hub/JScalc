/* Sequential logic export: random gate + flip-flop + latch nets; the C, Verilog and VHDL programs must print what the simulator says. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), {execFileSync, execFile} = require('child_process');
const S = require('../js/logicseq.js');
globalThis.window = globalThis.window || globalThis; globalThis.EC = globalThis.EC || {};
const {idents} = require('../js/devcalc.js');
let pass = 0, total = 0; const ok = (n, c, d = '') => { total++; if (c) pass++; else console.log('FAIL', n, String(d).slice(0, 400)); };
const has = c => { try { execFileSync('which', [c], {stdio: 'pipe'}); return true; } catch (e) { return false; } };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lseq')), T = Object.keys(S.FN);
function rnd(seed){ let s = seed * 7919 + 13; return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; }
function net(seed){
  const r = rnd(seed); for (let i = 0; i < 5; i++) r(); const pick = L => L[Math.floor(r() * L.length)];
  const k = Math.floor(r() * 4), ins = ['CLK', 'A', 'B', 'R'].slice(0, k + 1), inIds = ins.map((_, i) => i + 1), nf = 1 + Math.floor(r() * 4), F = [], G = [];
  for (let i = 0; i < nf; i++) F.push({id: 100 + i, t: 'FF', st: r() < .3 ? 1 : 0, note: 'bit ' + i});
  const pool = [...inIds.slice(1), ...F.map(f => f.id)];   // D never depends on the clock itself: that would be a race
  if (r() < .3 && k > 1){ const l = {id: 200, t: 'LAT', a: 2, b: 3, st: 0}; F.push(l); pool.push(200); }
  for (let i = 0; i < 2 + r() * 6; i++){ const t = pick(T); const g = {id: 10 + i, t, a: pick(pool), b: t === 'NOT' ? null : pick(pool)}; G.push(g); pool.push(g.id); }
  F.filter(f => f.t === 'FF').forEach((f, i, L) => { f.b = r() < .75 || !i ? 1 : L[i - 1].id; if (f.b === 1) f.a = pick(pool); else { G.push({id: 300 + i, t: 'NOT', a: f.id}); f.a = 300 + i; if (r() < .5){ G.push({id: 320 + i, t: pick(['NOT', 'NAND', 'NOR']), a: f.b, b: null}); const g = G[G.length - 1]; if (g.t !== 'NOT') g.b = f.b; f.b = g.id; } } f.c = k === 3 && r() < .5 ? 4 : null; });
  return {ins, inIds, clk: [1], outs: [{lab: 'Y', src: pool[pool.length - 1]}, ...F.map((f, i) => ({lab: 'Q' + i, src: f.id}))], gates: G.concat(F)};
}
const ff = (id, a, b, c) => ({id, t: 'FF', a, b, c, st: 0}), not = (id, a) => ({id, t: 'NOT', a});
const named = {
  toggle: {ins: ['CLK'], inIds: [1], clk: [1], outs: [{lab: 'Q', src: 5}], gates: [ff(5, 6, 1), not(6, 5)]},
  ripple: {ins: ['CLK'], inIds: [1], clk: [1], outs: [{lab: 'Q0', src: 5}, {lab: 'Q1', src: 7}, {lab: 'Q2', src: 9}], gates: [ff(5, 6, 1), not(6, 5), ff(7, 8, 6), not(8, 7), ff(9, 10, 8), not(10, 9)]},
  shift: {ins: ['D', 'CLK', 'CLR'], inIds: [1, 2, 3], clk: [2], outs: [{lab: 'Q0', src: 5}, {lab: 'Q1', src: 6}], gates: [ff(5, 1, 2, 3), ff(6, 5, 2, 3)]},
  latch: {ins: ['S', 'R'], inIds: [1, 2], clk: [], outs: [{lab: 'Q', src: 5}], gates: [{id: 5, t: 'LAT', a: 1, b: 2, st: 0}]},
  mod3: {ins: ['CLK'], inIds: [1], clk: [1], outs: [{lab: 'Q0', src: 5}, {lab: 'Q1', src: 6}], gates: [ff(5, 7, 1, 9), not(7, 5), ff(6, 8, 1, 9), {id: 8, t: 'XOR', a: 5, b: 6}, {id: 9, t: 'AND', a: 5, b: 6}]}
};
// known sequences
{ const col = (n, j) => S.trace(named[n]).filter((_, i) => i % 2 === 1).map(x => x.split(' ').slice(j).reverse().join(''));
  ok('toggle halves the clock', col('toggle', 1).slice(0, 4).join() === '1,0,1,0', col('toggle', 1));
  ok('ripple counts up', col('ripple', 1).slice(0, 9).join() === '001,010,011,100,101,110,111,000,001', col('ripple', 1));
  ok('clear at 3 makes a mod-3 counter', col('mod3', 1).slice(0, 6).join() === '01,10,00,01,10,00', col('mod3', 1)); }
const cases = Object.entries(named); for (let k = 0; k < 40; k++) cases.push(['r' + k, net(k + 1)]);
const run = (c, a, o) => new Promise(r => execFile(c, a, Object.assign({timeout: 20000}, o), (e, out, err) => r({e, out: String(out), err: String(err)})));
const vhdlTb = n => { const P = S.plan(n), I = idents(n.ins), O = idents(n.ins.concat(n.outs.map(o => o.lab))).slice(n.ins.length), nm = {}; n.inIds.forEach((id, i) => { nm[id] = I[i]; });
  const show = [...I, ...O].map(x => `write(l, ch(${x}));`).join(' write(l, string\'(" ")); ') + ' writeline(output, l);', R = P.rest;
  return `\nlibrary ieee; use ieee.std_logic_1164.all; use std.textio.all;\nentity tb is end; architecture t of tb is\n${I.map(x => `signal ${x} : std_logic := '0';`).join('\n')}\n${O.map(x => `signal ${x} : std_logic;`).join('\n')}
function ch(b : std_logic) return character is begin if b = '1' then return '1'; else return '0'; end if; end;\nbegin dut : entity work.circuit port map (${[...I, ...O].map(x => `${x} => ${x}`).join(', ')});
process variable l : line; begin\nfor c in 0 to ${P.combos * (P.twice ? 2 : 1) - 1} loop\n${R.map((id, i) => `if (c / ${1 << (R.length - 1 - i)}) mod 2 = 1 then ${nm[id]} <= '1'; else ${nm[id]} <= '0'; end if;`).join('\n')}\nwait for 50 ns; ${show}
${P.clk.length ? `for p in 1 to ${P.pulses} loop ${P.clk.map(i => nm[i] + " <= '1';").join(' ')} wait for 50 ns; ${show}\n${P.clk.map(i => nm[i] + " <= '0';").join(' ')} wait for 50 ns; ${show}\nend loop;` : ''}\nend loop; wait; end process; end;\n`; };
async function one([name, n]){
  const want = S.trace(n).join('|'), f = x => path.join(TMP, name + x);
  if (has('gcc')){ fs.writeFileSync(f('.c'), S.code(n, 'c', idents)); const c = await run('gcc', ['-std=c99', '-Wall', '-Werror', '-Wno-unused-variable', '-Wno-tautological-compare', '-Wno-unused-but-set-variable', '-o', f('c'), f('.c')]); ok(name + ' C compiles', !c.e, c.err); if (!c.e){ const g = await run(f('c'), []); ok(name + ' C runs like the drawing', g.out.trim().split('\n').slice(1).join('|') === want, '\n' + g.out.trim().split('\n').slice(1).join('|').slice(0, 180) + '\n' + want.slice(0, 180)); } }
  if (has('iverilog')){ fs.writeFileSync(f('.v'), S.code(n, 'verilog', idents)); const c = await run('iverilog', ['-g2005', '-s', 'circuit_tb', '-o', f('vv'), f('.v')]); ok(name + ' Verilog compiles', !c.e, c.err); if (!c.e){ const g = await run('vvp', ['-n', f('vv')]); ok(name + ' Verilog runs like the drawing', g.out.split('\n').filter(l => /^[01x ]+$/.test(l)).join('|') === want, '\n' + g.out.split('\n').slice(1).join('|').slice(0, 180) + '\n' + want.slice(0, 180)); } }
  if (has('ghdl')){ const d = fs.mkdtempSync(f('g')), file = path.join(d, 'c.vhd'); fs.writeFileSync(file, S.code(n, 'vhdl', idents) + vhdlTb(n)); const o = {cwd: d}; let c = await run('ghdl', ['-a', '--std=93', file], o); if (!c.e) c = await run('ghdl', ['-e', '--std=93', 'tb'], o); ok(name + ' VHDL compiles', !c.e, c.err); if (!c.e){ const g = await run('ghdl', ['-r', '--std=93', 'tb'], o); ok(name + ' VHDL runs like the drawing', g.out.trim().split('\n').join('|') === want, '\n' + g.out.trim().split('\n').join('|').slice(0, 180) + '\n' + want.slice(0, 180) + g.err); } }
}
// delays
{ const n = {ins: ['A', 'B'], inIds: [1, 2], clk: [], outs: [{lab: 'Y', src: 5}], gates: [not(3, 1), {id: 4, t: 'AND', a: 1, b: 2}, {id: 6, t: 'AND', a: 3, b: 2}, {id: 5, t: 'OR', a: 4, b: 6}]};
  const t = S.timing(n); ok('critical path NOT + AND + OR', t.crit.t === 20 && t.crit.path.join() === '1,3,6,5', JSON.stringify(t.crit));
  // Y = AB + A'B with B = 1: A falling makes a 0 glitch as long as the inverter delay
  const V0 = S.machine(n)({1: 1, 2: 1}), r = S.ripple(n, V0, {1: 0}); ok('static-1 hazard', JSON.stringify(r.W[5]) === '[[13,0],[20,1]]' && r.glitch(5), JSON.stringify(r.W));
  const c = S.timing(named.toggle); ok('clock limit of a toggle: tCQ + tNOT + tsu', c.reg.need === 14 + 7 + 12 && Math.abs(c.fmax - 1e9 / 33) < 1, JSON.stringify(c));
  const rp = S.timing(named.ripple); ok('ripple counter: delays add up', rp.outs[2].t === 14 * 3 + 7 * 2, JSON.stringify(rp.outs));
  for (let k = 0; k < 60; k++){ const q = net(k + 100), m = S.machine(q), I = {}; q.inIds.forEach(id => { I[id] = 0; }); const V = m(I); const comb = {...q, gates: q.gates.filter(g => !S.isMem(g))}; const ch = q.inIds[k % q.inIds.length]; const st = {}; q.gates.filter(S.isMem).forEach(g => { st[g.id] = V[g.id]; }); const a = S.ripple(comb, V, {[ch]: 1}), b = S.machine(comb)({...I, ...st, [ch]: 1}); ok('ripple settles to the logic value ' + k, comb.gates.every(g => a.V[g.id] === b[g.id])); } }
(async () => { const q = cases.slice(); await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()); })); fs.rmSync(TMP, {recursive: true, force: true}); console.log(`logicseq ${pass}/${total} ok`); process.exit(pass === total ? 0 : 1); })();
