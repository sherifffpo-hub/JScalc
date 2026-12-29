/* PLC app (course file "03-PLC"). Three tabs:
   Ladder — write a relay-ladder program (one rung per line), see it drawn as a ladder, run the scan cycle and
            flip the field inputs; true instructions light up, timers and counters tick, combinational programs get
            a truth table. Presets are the book's figures and end-of-chapter problems.
   Process control — on/off with deadband and P / PI / PD / PID on a simulated first-order process (Chapter 14).
   Calculators — 4–20 mA scaling, proportional band, time proportioning, memory size, PLC size class.
   Engine: EC.plccore (js/plccore.js). */
(function(){
'use strict';
const {$, $$} = EC;
const P = EC.plccore;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const fx = (x, s = 4) => typeof x !== 'number' || !isFinite(x) ? '—' : String(+x.toPrecision(s)).replace(/^-/, '−');

const PRESETS = [
 ['Fig 1-20 · Mixer motor (pressure AND temperature, OR manual)', `# I1 Pressure switch
# I2 Temperature switch
# I3 Manual pushbutton (push)
# O1 Motor starter M
// O1 = I1·I2 + I3
[XIC I1 XIC I2 , XIC I3] OTE O1`],
 ['Fig 1-23 · Modified mixer (manual only when hot)', `# I1 Pressure switch
# I2 Temperature switch
# I3 Manual pushbutton (push)
# O1 Motor starter M
// the pushbutton works at any pressure, but not unless the temperature is reached
XIC I2 [XIC I1 , XIC I3] OTE O1`],
 ['Problem 1 · Output when A AND B', `# I0 Switch A
# I1 Switch B
# O0 Output
XIC I0 XIC I1 OTE O0`],
 ['Problem 2 · Output when A OR B', `# I0 Switch A
# I1 Switch B
# O0 Output
[XIC I0 , XIC I1] OTE O0`],
 ['Problem 3 · Lamp when (A AND B) OR (C AND D)', `# I0 PB A (push)
# I1 PB B (push)
# I2 PB C (push)
# I3 PB D (push)
# O0 Lamp
[XIC I0 XIC I1 , XIC I2 XIC I3] OTE O0`],
 ['Start / stop motor with seal-in contact', `# I0 Start PB (push)
# I1 Stop PB (push)
# O0 Motor
// the motor's own contact O0 holds the rung after Start is released
[XIC I0 , XIC O0] XIO I1 OTE O0`],
 ['Latch / unlatch (OTL, OTU)', `# I0 Set PB (push)
# I1 Reset PB (push)
# O0 Alarm lamp
XIC I0 OTL O0
XIC I1 OTU O0`],
 ['TON · Lamp 3 s after the switch closes', `# I0 Switch
# O0 Lamp
XIC I0 TON T0 3
XIC T0.DN OTE O0`],
 ['TOF · Fan runs 5 s after the heater stops', `# I0 Heater switch
# O0 Heater
# O1 Cooling fan
XIC I0 OTE O0
XIC I0 TOF T1 5
XIC T1.DN OTE O1`],
 ['CTU · Box counter: light after 5 boxes, reset button', `# I0 Box sensor (push)
# I1 Reset PB (push)
# O0 Batch done lamp
XIC I0 CTU C0 5
XIC C0.DN OTE O0
XIC I1 RES C0`],
 ['Traffic light with three timers', `# O0 Green
# O1 Yellow
# O2 Red
// T0 green 5 s → T1 yellow 2 s → T2 red 5 s → restart
XIO T2.DN TON T0 5
XIC T0.DN TON T1 2
XIC T1.DN TON T2 5
XIO T0.DN OTE O0
XIC T0.DN XIO T1.DN OTE O1
XIC T1.DN OTE O2`],
 ['Tank: fill pump with high / low level switches', `# I0 Low level switch
# I1 High level switch
# I2 Auto mode
# O0 Fill pump
// pump starts when the level drops below LOW and runs until HIGH (hysteresis by seal-in)
XIC I2 [XIO I0 , XIC O0] XIO I1 OTE O0`],
 ['Compare · Warn when the count reaches 3', `# I0 Pulse (push)
# I1 Reset (push)
# O0 Count ≥ 3
# O1 Count = 5
XIC I0 CTU C1 10
GEQ C1.ACC 3 OTE O0
EQU C1.ACC 5 OTE O1
XIC I1 RES C1`]
];

let st = EC.store.get('plc', {tab: 'lad', src: PRESETS[0][1], pid: null, speed: 1});
const root = $('#v-plc');
root.innerHTML = `<div class="tabs" id="ptabs" role="tablist"><button role="tab" data-t="lad">Ladder logic</button><button role="tab" data-t="pid">On/off &amp; PID</button><button role="tab" data-t="calc">Calculators</button></div>
<div class="mwrap" id="plad"><div class="mside scroll">
 <label class="field">Program from the book<select class="inp" id="ppre"><option value="">— load a program —</option>${PRESETS.map((p, i) => `<option value="${i}">${esc(p[0])}</option>`).join('')}</select></label>
 <label class="field" style="margin-top:8px"><span>Program — one rung per line, <span class="mono">[ a , b ]</span> = parallel branch</span><textarea class="inp mono psrc" id="psrc" rows="10" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label>
 <div id="perr" class="err"></div>
 <details class="phelp"><summary>Instruction set</summary><table class="ptbl">${Object.entries(P.HELP).map(([k, h]) => `<tr><td class="mono">${k}</td><td>${h[0]}<br><span class="mut">${h[1]}</span><br><span class="mono">${esc(h[2])}</span></td></tr>`).join('')}</table>
 <p class="hint">Addresses: I0–I15 inputs, O0–O15 outputs, B0–B63 bits, N0–N15 words, T0–T15 timers (.DN .TT .EN .ACC), C0–C15 counters (.DN .ACC). Allen-Bradley forms (I:0/1, T4:0.DN) and Q1 outputs work too. <span class="mono"># I1 Name</span> names an input; add <span class="mono">(push)</span> to make it a momentary pushbutton. <span class="mono">//</span> starts a comment.</p></details>
</div>
<div class="mout scroll paper">
 <div class="row pctl"><button class="btn" id="prun">▶ Run</button><button class="btn" id="pstep" title="One scan">1 scan</button><button class="btn" id="preset" title="Clear all memory">Reset</button>
  <label class="field prate">Speed<select class="inp" id="pspd"><option value="0.5">½×</option><option value="1">1×</option><option value="2">2×</option><option value="5">5×</option></select></label><span class="hint" id="pinfo"></span></div>
 <div class="pio"><div><h4>Inputs</h4><div id="pins" class="pbtns"></div></div><div><h4>Outputs</h4><div id="pouts" class="pbtns"></div></div></div>
 <div id="pld" class="pld"></div>
 <div id="ptc"></div><div id="pexp" class="eout"></div>
</div></div>
<div class="mwrap" id="ppid" hidden><div class="mside scroll"><div id="pform" class="mform"></div></div><div class="mout scroll paper"><div id="psum" class="msum"></div><div id="pplot"></div><div class="eout" id="pnote"></div></div></div>
<div class="mout scroll paper" id="pcalc" hidden></div>`;

// ---------- ladder ----------
let prog = {rungs: [], names: {}, errors: []}, m = P.machine(), hot = [], timer = 0, inputs = new Array(16).fill(0), lastT = 0;
const nm = a => prog.names[a] || '';
const push = a => /\(push\)/i.test(nm(a));
const used = L => { const s = new Set(); const w = items => items.forEach(it => { if (it.op === 'BR') it.legs.forEach(w); else it.args.forEach(x => { if (typeof x === 'string' && x[0] === L) s.add(x.split('.')[0]); }); });
  prog.rungs.forEach(r => { w(r.cond); w(r.outs); }); Object.keys(prog.names).forEach(a => { if (a[0] === L) s.add(a); }); return [...s].sort((a, b) => +a.slice(1) - +b.slice(1)); };

function compile(){
  prog = P.parse($('#psrc').value);
  $('#perr').innerHTML = prog.errors.map(esc).join('<br>');
  st.src = $('#psrc').value; EC.store.set('plc', st);
  m = P.machine(); hot = P.scan(prog, m, 0, inputs);
  drawIO(); drawLadder(); drawInfo();
}
function drawIO(){
  const ins = used('I'), outs = used('O');
  $('#pins').innerHTML = ins.length ? ins.map(a => { const k = +a.slice(1); return `<button class="btn pin${push(a) ? ' ppush' : ''}" data-in="${k}" aria-pressed="${!!inputs[k]}"><b class="mono">${a}</b><span>${esc(nm(a).replace(/\s*\(push\)/i, '') || (push(a) ? 'pushbutton' : 'switch'))}</span></button>`; }).join('') : '<span class="hint">No inputs used</span>';
  $('#pouts').innerHTML = outs.length ? outs.map(a => `<div class="plamp" data-out="${a}"><i></i><b class="mono">${a}</b><span>${esc(nm(a))}</span></div>`).join('') : '<span class="hint">No outputs</span>';
}
function refreshIO(){
  $$('#pins [data-in]').forEach(b => b.setAttribute('aria-pressed', String(!!inputs[+b.dataset.in])));
  $$('#pouts [data-out]').forEach(d => d.classList.toggle('on', !!P.get(m, d.dataset.out)));
}
const BW = 78, BH = 58, OW = 96;
function size(items){ let w = 0, h = BH; items.forEach(it => { if (it.op === 'BR'){ const s = it.legs.map(size); w += Math.max(...s.map(q => q.w)) + 16; h = Math.max(h, s.reduce((a, q) => a + q.h, 0)); } else { w += it.out ? OW : BW; } }); return {w: Math.max(w, 30), h}; }
function sym(it, x, y, on){
  const a = it.args[0], lab = `<text x="${x + BW / 2}" y="${y - 16}" class="padr">${esc(a)}</text>` + (nm(a) ? `<text x="${x + BW / 2}" y="${y + 26}" class="pnm">${esc(nm(a).replace(/\s*\(push\)/i, '').slice(0, 11))}</text>` : '');
  const cls = on ? 'pon' : 'poff', cx = x + BW / 2;
  if (it.op === 'XIC' || it.op === 'XIO') return `<path d="M${x} ${y}H${cx - 9}M${cx + 9} ${y}H${x + BW}" class="pw ${cls}"/><path d="M${cx - 9} ${y - 12}V${y + 12}M${cx + 9} ${y - 12}V${y + 12}${it.op === 'XIO' ? `M${cx - 12} ${y + 12}L${cx + 12} ${y - 12}` : ''}" class="pc ${cls}"/>` + lab + `<rect x="${cx - 14}" y="${y - 14}" width="28" height="28" class="phit" data-addr="${esc(a)}"/>`;
  if (it.op === 'ONS') return `<path d="M${x} ${y}H${x + BW}" class="pw ${cls}"/><rect x="${cx - 18}" y="${y - 10}" width="36" height="20" class="pbx ${cls}"/><text x="${cx}" y="${y + 4}" class="pop">ONS</text>` + lab;
  // compare box
  const sy = {EQU: '=', NEQ: '≠', GRT: '>', LES: '<', GEQ: '≥', LEQ: '≤'}[it.op];
  return `<path d="M${x} ${y}H${x + 6}M${x + BW - 6} ${y}H${x + BW}" class="pw ${cls}"/><rect x="${x + 6}" y="${y - 20}" width="${BW - 12}" height="40" rx="3" class="pbx ${cls}"/><text x="${cx}" y="${y - 6}" class="pop">${it.op}</text><text x="${cx}" y="${y + 10}" class="pnm">${esc(String(it.args[0]))} ${sy} ${esc(String(it.args[1]))}</text>`;
}
function osym(it, x, y, on){
  const a = it.args[0], cls = on ? 'pon' : 'poff', cx = x + OW / 2, w = OW;
  if (/^OT[ELU]$/.test(it.op) || it.op === 'RES'){
    const t = {OTE: '', OTL: 'L', OTU: 'U', RES: 'RES'}[it.op];
    return `<path d="M${x} ${y}H${cx - 13}M${cx + 13} ${y}H${x + w}" class="pw ${cls}"/><path d="M${cx - 6} ${y - 13}A14 14 0 0 0 ${cx - 6} ${y + 13}M${cx + 6} ${y - 13}A14 14 0 0 1 ${cx + 6} ${y + 13}" class="pc ${cls}"/><text x="${cx}" y="${y + 4}" class="pop">${t}</text><text x="${cx}" y="${y - 18}" class="padr">${esc(a)}</text>` + (nm(a) ? `<text x="${cx}" y="${y + 28}" class="pnm">${esc(nm(a).slice(0, 13))}</text>` : '');
  }
  const s = it.op[0] === 'T' || it.op === 'RTO' ? m.T[+a.slice(1)] : it.op[0] === 'C' ? m.C[+a.slice(1)] : null;
  const l2 = s ? `PRE ${fx(it.args[1], 3)}  ACC ${fx(s.ACC, 3)}` : it.op === 'MOV' ? `${esc(String(it.args[0]))} → ${esc(String(it.args[1]))}` : `${esc(String(it.args[0]))} ${it.op === 'ADD' ? '+' : '−'} ${esc(String(it.args[1]))} → ${esc(String(it.args[2]))}`;
  const bits = s ? (it.op[0] === 'C' ? `${s.DN ? 'DN' : ''}` : `${s.TT ? 'TT ' : ''}${s.DN ? 'DN' : ''}`) : '';
  return `<path d="M${x} ${y}H${x + 4}M${x + w - 4} ${y}H${x + w}" class="pw ${cls}"/><rect x="${x + 4}" y="${y - 24}" width="${w - 8}" height="48" rx="3" class="pbx ${cls}"/><text x="${cx}" y="${y - 10}" class="pop">${it.op} ${s ? esc(a) : ''}</text><text x="${cx}" y="${y + 5}" class="pnm">${l2}</text><text x="${cx}" y="${y + 18}" class="pbit">${bits}</text>`;
}
function layout(items, x, y, lit, out){
  let g = '';
  items.forEach(it => {
    if (it.op === 'BR'){
      const s = it.legs.map(size), bw = Math.max(...s.map(q => q.w)); let yy = y; const ys = [];
      it.legs.forEach((leg, k) => { ys.push(yy); g += `<path d="M${x} ${yy}H${x + 8}" class="pw"/>` + layout(leg, x + 8, yy, lit, out) + `<path d="M${x + 8 + s[k].w} ${yy}H${x + 8 + bw + 8}" class="pw"/>`; yy += s[k].h; });
      g += `<path d="M${x} ${ys[0]}V${ys.at(-1)}M${x + bw + 16} ${ys[0]}V${ys.at(-1)}" class="pw"/>`;
      x += bw + 16;
    } else { g += it.out ? osym(it, x, y, lit.has(it)) : sym(it, x, y, lit.has(it)); x += it.out ? OW : BW; }
  });
  return g;
}
function drawLadder(){
  if (!prog.rungs.length){ $('#pld').innerHTML = '<p class="hint">Write a rung, for example <span class="mono">XIC I1 OTE O1</span>, or load a program from the book.</p>'; return; }
  const rows = prog.rungs.map(r => ({r, c: size(r.cond), o: {w: OW, h: r.outs.length * BH}}));
  const W = Math.max(...rows.map(q => q.c.w + q.o.w)) + 110;
  let y = 14, g = '';
  rows.forEach((q, i) => {
    const h = Math.max(q.c.h, q.o.h) + 30, yy = y + 42, h0 = hot[i] || {lit: new Set(), rc: false};
    g += `<text x="6" y="${yy + 4}" class="prn">${i + 1}</text>` + `<path d="M30 ${yy}H40" class="pw ${h0.rc || q.r.cond.length ? '' : ''}"/>` + layout(q.r.cond, 40, yy, h0.lit, false);
    const ox = W - 24 - OW;
    g += `<path d="M${40 + q.c.w} ${yy}H${ox}" class="pw ${h0.rc ? 'pon' : 'poff'}"/>`;
    q.r.outs.forEach((o, k) => { const oy = yy + k * BH; g += (k ? `<path d="M${ox - 10} ${yy}V${oy}H${ox}" class="pw"/>` : '') + osym(o, ox, oy, h0.lit.has(o)) + `<path d="M${ox + OW} ${oy}H${W - 24}" class="pw"/>`; });
    g += `<text x="${40}" y="${y + 8}" class="pexp">${esc(P.expr(q.r))}</text>`;
    y += h;
  });
  $('#pld').innerHTML = `<svg viewBox="0 0 ${W} ${y + 10}" width="${W}" class="plad" role="img" aria-label="Ladder diagram"><path d="M30 6V${y + 4}M${W - 24} 6V${y + 4}" class="prail"/><text x="22" y="10" class="padr">L1</text><text x="${W - 30}" y="10" class="padr">L2</text>${g}</svg>`;
}
function drawInfo(){
  $('#pinfo').textContent = `${prog.rungs.length} rung${prog.rungs.length === 1 ? '' : 's'} · scan ${m.scans} · ${fx(m.time, 3)} s`;
  const T = used('T'), C = used('C');
  $('#ptc').innerHTML = T.length || C.length ? `<table class="ptbl pst"><tr><th></th><th>PRE</th><th>ACC</th><th>EN/CU</th><th>TT</th><th>DN</th></tr>${T.map(a => { const s = m.T[+a.slice(1)]; return `<tr><td class="mono">${a}</td><td>${fx(s.PRE, 3)} s</td><td>${fx(s.ACC, 3)} s</td><td>${s.EN}</td><td>${s.TT}</td><td>${s.DN}</td></tr>`; }).join('')}${C.map(a => { const s = m.C[+a.slice(1)]; return `<tr><td class="mono">${a}</td><td>${s.PRE}</td><td>${s.ACC}</td><td>${s.CU}</td><td>—</td><td>${s.DN}</td></tr>`; }).join('')}</table>` : '';
  const tt = P.truth(prog);
  $('#pexp').innerHTML = `<div class="st"><h4>Scan cycle</h4><div class="eq">read inputs → execute the rungs top to bottom → update outputs → diagnostics &amp; communication → repeat</div></div>` +
    (prog.rungs.length ? `<div class="st"><h4>Boolean form of each rung</h4>${prog.rungs.map((r, i) => `<div class="eq">Rung ${i + 1}: ${r.outs.map(o => `${o.op} ${esc(String(o.args[0]))}`).join(', ')} ⇐ ${esc(P.expr(r))}</div>`).join('')}</div>` : '') +
    (tt ? `<div class="st"><h4>Truth table</h4><table class="ptbl ptt"><tr>${tt.ins.map(a => `<th>${a}</th>`).join('')}<th class="psep"></th>${tt.outs.map(a => `<th>${a}</th>`).join('')}</tr>${tt.rows.map(([i, o]) => `<tr>${i.map(x => `<td>${x}</td>`).join('')}<td class="psep"></td>${o.map(x => `<td class="${x ? 'p1' : ''}">${x}</td>`).join('')}</tr>`).join('')}</table></div>` : '');
}
function tick(){
  const now = performance.now(), dt = Math.min(0.25, (now - lastT) / 1000) * (+st.speed || 1); lastT = now;
  hot = P.scan(prog, m, dt, inputs);
  refreshIO(); drawLadder(); drawInfo();
}
function run(on){
  clearInterval(timer); timer = 0;
  if (on){ lastT = performance.now(); timer = setInterval(() => { if (!root.classList.contains('act')) return run(false); tick(); }, 60); }
  $('#prun').textContent = on ? '■ Stop' : '▶ Run'; $('#prun').setAttribute('aria-pressed', String(!!on));
}
const setIn = (k, v) => { inputs[k] = v ? 1 : 0; if (!timer){ hot = P.scan(prog, m, 0.06 * (+st.speed || 1), inputs); refreshIO(); drawLadder(); drawInfo(); } else refreshIO(); };
$('#pins').addEventListener('pointerdown', e => { const b = e.target.closest('[data-in]'); if (!b) return; const k = +b.dataset.in; if (b.classList.contains('ppush')){ setIn(k, 1); const up = () => { setIn(k, 0); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointerup', up); addEventListener('pointercancel', up); } });
$('#pins').addEventListener('click', e => { const b = e.target.closest('[data-in]'); if (!b || b.classList.contains('ppush')) return; const k = +b.dataset.in; setIn(k, !inputs[k]); });
$('#pins').addEventListener('keydown', e => { const b = e.target.closest('.ppush'); if (b && (e.key === ' ' || e.key === 'Enter') && !e.repeat){ e.preventDefault(); setIn(+b.dataset.in, 1); const up = () => { setIn(+b.dataset.in, 0); b.removeEventListener('keyup', up); }; b.addEventListener('keyup', up); } });
$('#pld').addEventListener('click', e => { const h = e.target.closest('[data-addr]'); if (!h) return; const a = h.dataset.addr; if (/^I\d+$/.test(a)){ const k = +a.slice(1); setIn(k, !inputs[k]); } });
$('#prun').addEventListener('click', () => run(!timer));
$('#pstep').addEventListener('click', () => { run(false); hot = P.scan(prog, m, 0.1 * (+st.speed || 1), inputs); refreshIO(); drawLadder(); drawInfo(); });
$('#preset').addEventListener('click', () => { inputs.fill(0); compile(); });
$('#pspd').addEventListener('change', e => { st.speed = +e.target.value; EC.store.set('plc', st); });
$('#psrc').addEventListener('input', () => { clearTimeout(compile.t); compile.t = setTimeout(compile, 250); });
$('#ppre').addEventListener('change', e => { const k = e.target.value; if (k === '') return; const old = $('#psrc').value; $('#psrc').value = PRESETS[k][1]; inputs.fill(0); compile(); e.target.value = ''; EC.toast('Program loaded', 'Undo', () => { $('#psrc').value = old; compile(); }); });

// ---------- process control (on/off and PID) ----------
const PF = [['mode', 'Controller', 's:ONOFF|P|PI|PD|PID'], ['sp', 'Set-point SP', '°C'], ['sp0', 'Start value', '°C'], ['Kp', 'Proportional gain Kp', '%/°C'], ['Ki', 'Integral gain Ki', '%/(°C·s)'], ['Kd', 'Derivative gain Kd', '%·s/°C'], ['db', 'On/off deadband', '°C'],
  ['K', 'Process gain K', '°C per %'], ['tau', 'Time constant τ', 's'], ['theta', 'Dead time θ', 's'], ['amb', 'Ambient', '°C'], ['dist', 'Load disturbance', '°C/s·τ'], ['tDist', 'Disturbance at', 's'], ['T', 'Simulate for', 's']];
const PEX = [['On/off heater with a 2 °C deadband', {mode: 'ONOFF', sp: 50, sp0: 20, db: 2, K: 1, tau: 10, theta: 1, amb: 20, T: 120}],
  ['P only: the steady-state offset (droop)', {mode: 'P', sp: 50, sp0: 20, Kp: 3, K: 1, tau: 10, theta: 0.5, amb: 20, T: 120}],
  ['PI: integral action removes the offset', {mode: 'PI', sp: 50, sp0: 20, Kp: 3, Ki: 0.3, K: 1, tau: 10, theta: 0.5, amb: 20, T: 120}],
  ['PID with dead time and a disturbance', {mode: 'PID', sp: 50, sp0: 20, Kp: 3, Ki: 0.3, Kd: 2, K: 1, tau: 10, theta: 1, amb: 20, dist: -15, tDist: 70, T: 120}],
  ['Too much gain: oscillation', {mode: 'PI', sp: 50, sp0: 20, Kp: 12, Ki: 3, K: 1, tau: 10, theta: 2, amb: 20, T: 120}],
  ['PD: derivative brakes the approach', {mode: 'PD', sp: 50, sp0: 20, Kp: 6, Kd: 6, K: 1, tau: 10, theta: 0.5, amb: 20, T: 120}]];
let pv = st.pid || PEX[3][1];
function pidForm(){
  $('#pform').innerHTML = `<label class="field wide">Example<select class="inp" id="pex"><option value="">— load an example —</option>${PEX.map((e, k) => `<option value="${k}">${esc(e[0])}</option>`).join('')}</select></label>` +
    PF.map(([k, l, u]) => u.startsWith('s:') ? `<label class="field">${l}<select class="inp" data-k="${k}">${u.slice(2).split('|').map(o => `<option ${pv[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>` :
      `<label class="field"><span>${l} <span class="u">[${u}]</span></span><input class="inp" inputmode="decimal" data-k="${k}" value="${pv[k] ?? ''}" autocomplete="off"></label>`).join('') +
    `<p class="hint wide">Process: τ·dPV/dt = −(PV − ambient) + K·u(t − θ) + disturbance, output u limited to 0–100 %. The set-point steps at t = 5 s.</p>`;
  pidRun();
}
function pidRun(){
  const v = {}; $$('#pform [data-k]').forEach(el => { const k = el.dataset.k; if (el.tagName === 'SELECT') v[k] = el.value; else if (el.value.trim() !== ''){ const x = Number(el.value); if (isFinite(x)) v[k] = x; } });
  pv = v; st.pid = v; EC.store.set('plc', st);
  const r = P.pidSim(v), s = r.stats, mode = v.mode;
  const cards = [['Overshoot', fx(s.overshoot, 3), '%'], ['Rise time (90 %)', s.tRise == null ? 'not reached' : fx(s.tRise, 3), s.tRise == null ? '' : 's'], ['Settling (±2 %)', s.tSettle == null ? 'does not settle' : fx(s.tSettle, 3), s.tSettle == null ? '' : 's'],
    ['Steady-state error', fx(s.offset, 3), '°C'], ['Cycling amplitude', fx(s.ripple, 3), '°C'], ['Output needed at SP', fx(s.uSS, 3), '%']];
  $('#psum').innerHTML = `<div class="ans">${cards.map(([l, b, u]) => `<div><span>${l}</span><b>${b}</b> <i>${u}</i></div>`).join('')}</div>`;
  $('#pplot').innerHTML = plot(r);
  const notes = {ONOFF: 'On/off: the output is fully on below SP − deadband/2 and fully off above SP + deadband/2. The PV hunts (oscillates) around the set-point; a wider deadband means slower, larger cycles but less switching.',
    P: 'Proportional: the output is proportional to the error. Because some output is needed to hold the PV above ambient, a steady error (offset / droop) is left: e = u_needed / Kp.',
    PI: 'Proportional + integral (reset): the integral keeps changing the output while any error remains, so the offset goes to zero. Too much integral gain gives overshoot and oscillation.',
    PD: 'Proportional + derivative (rate): the derivative responds to how fast the error changes and brakes the approach, reducing overshoot, but it does not remove the offset.',
    PID: 'PID: P gives smooth control without hunting, I removes the offset, D reacts quickly to fast changes and disturbances. Tune Kp first, then Ki for the offset, then Kd for overshoot.'};
  $('#pnote').innerHTML = `<div class="st"><h4>${mode === 'ONOFF' ? 'On/off control' : mode + ' control'}</h4><div class="eq">${notes[mode]}</div>${mode === 'ONOFF' ? '' : `<div class="eq">u(t) = Kp·e(t) + Ki·∫e dt + Kd·de/dt,  e = SP − PV</div>`}</div>`;
}
function plot(r){
  const W = 520, H = 300, top = 190, n = r.t.length, T = r.t[n - 1];
  const ys = r.y.concat(r.sp), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = (y1 - y0) * 0.08 || 1;
  const X = t => 40 + t / T * (W - 56), Y = v => 12 + (y1 + pad - v) / (y1 - y0 + 2 * pad) * (top - 24), U = u => top + 18 + (100 - u) / 100 * (H - top - 32);
  const line = (arr, fy) => arr.map((v, i) => i % 3 && i !== n - 1 ? '' : `${i ? 'L' : 'M'}${X(r.t[i]).toFixed(1)} ${fy(v).toFixed(1)}`).join('');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(k => `<text x="${X(T * k)}" y="${H - 2}" class="ptk">${fx(T * k, 3)}</text>`).join('');
  const yt = [y0, (y0 + y1) / 2, y1].map(v => `<text x="34" y="${Y(v) + 4}" class="ptk" text-anchor="end">${fx(v, 3)}</text><path d="M40 ${Y(v)}H${W - 16}" class="pgrid"/>`).join('');
  return `<svg class="mfig pfig" viewBox="0 0 ${W} ${H}" role="img" aria-label="Process response">${yt}<path d="M40 ${top + 18}H${W - 16}M40 ${H - 14}H${W - 16}" class="pgrid"/>
<path d="${line(r.sp, Y)}" class="psp"/><path d="${line(r.y, Y)}" class="ppv"/><path d="${line(r.u, U)}" class="pu"/>
<text x="44" y="22" class="ppvt">PV</text><text x="72" y="22" class="pspt">SP</text><text x="44" y="${top + 30}" class="put">output u 0–100 %</text>${ticks}<text x="${W - 16}" y="${H - 18}" class="ptk" text-anchor="end">t [s]</text></svg>`;
}
$('#pform').addEventListener('input', () => { clearTimeout(pidRun.t); pidRun.t = setTimeout(pidRun, 120); });
$('#pform').addEventListener('change', e => { if (e.target.id === 'pex'){ const k = e.target.value; if (k === '') return; pv = Object.assign({}, PEX[k][1]); pidForm(); } else pidRun(); });

// ---------- calculators ----------
function calcPage(){
  $('#pcalc').innerHTML = `<div class="pcards">
<div class="card"><h3>4–20 mA signal</h3><p class="hint">4 mA = 0 %, 20 mA = 100 % (Fig 14-14). Below 4 mA means an open circuit.</p><div class="clin"><label class="field">Range low<input class="inp" id="c4lo" value="0" inputmode="decimal"></label><label class="field">Range high<input class="inp" id="c4hi" value="100" inputmode="decimal"></label><label class="field">Current [mA]<input class="inp" id="c4ma" value="12" inputmode="decimal"></label><label class="field">or value<input class="inp" id="c4v" inputmode="decimal" placeholder="—"></label></div><div class="eq pcal" id="c4o"></div></div>
<div class="card"><h3>Proportional band (time proportioning)</h3><p class="hint">Fig 14-16: set-point 500 °F, band 80 °F, 20 s cycle.</p><div class="clin"><label class="field">Set-point<input class="inp" id="cbsp" value="500" inputmode="decimal"></label><label class="field">Band<input class="inp" id="cbpb" value="80" inputmode="decimal"></label><label class="field">Cycle [s]<input class="inp" id="cbcy" value="20" inputmode="decimal"></label></div><div id="cbo"></div></div>
<div class="card"><h3>Heater power by duty cycle</h3><p class="hint">Fig 14-15: a 200 W element switched on part of the time.</p><div class="clin"><label class="field">Heater [W]<input class="inp" id="chp" value="200" inputmode="decimal"></label><label class="field">On time [%]<input class="inp" id="chd" value="50" inputmode="decimal"></label><label class="field">or wanted power [W]<input class="inp" id="chw" inputmode="decimal" placeholder="—"></label></div><div class="eq pcal" id="cho"></div></div>
<div class="card"><h3>PLC memory size</h3><p class="hint">1 K = 1024. Problem 20: 16-bit words, 8 K words.</p><div class="clin"><label class="field">K words<input class="inp" id="cmk" value="8" inputmode="decimal"></label><label class="field">Bits per word<input class="inp" id="cmb" value="16" inputmode="decimal"></label></div><div class="eq pcal" id="cmo"></div></div>
<div class="card"><h3>PLC size class</h3><p class="hint">Section 1.6: by the number of I/O points.</p><div class="clin"><label class="field">I/O points<input class="inp" id="csz" value="64" inputmode="decimal"></label></div><div class="eq pcal" id="cszo"></div></div></div>`;
  calcRun();
}
const nv = id => { const s = ($('#' + id).value || '').trim(); if (s === '') return null; const x = Number(s); return isFinite(x) ? x : null; };
function calcRun(){
  const lo = nv('c4lo') ?? 0, hi = nv('c4hi') ?? 100, v = nv('c4v'), a = v != null ? P.ma({lo, hi, val: v}) : P.ma({lo, hi, mA: nv('c4ma') ?? 4});
  $('#c4o').innerHTML = `${fx(a.mA, 4)} mA ⇔ <b>${fx(a.pct, 4)} %</b> ⇔ <b>${fx(a.val, 4)}</b> &nbsp;(${a.fault})<br><span class="mut">mA = 4 + 16·(value − low)/(high − low)</span>`;
  const rows = P.band({sp: nv('cbsp') ?? 500, pb: nv('cbpb') ?? 80, cycle: nv('cbcy') ?? 20});
  $('#cbo').innerHTML = `<table class="ptbl"><tr><th>Temp</th><th>% output</th><th>On [s]</th><th>Off [s]</th><th>4–20 mA</th></tr>${rows.map(q => `<tr><td>${fx(q.T, 4)}</td><td>${fx(q.pct, 3)}</td><td>${fx(q.on, 3)}</td><td>${fx(q.off, 3)}</td><td>${fx(q.mA, 3)}</td></tr>`).join('')}</table>`;
  const Pw = nv('chp') ?? 200, want = nv('chw'), d = want != null ? want / Pw * 100 : (nv('chd') ?? 50);
  $('#cho').innerHTML = `On ${fx(d, 4)} % of the time ⇒ average power <b>${fx(P.duty(Pw, d), 4)} W</b>`;
  const kw = nv('cmk') ?? 8, b = nv('cmb') ?? 16;
  $('#cmo').innerHTML = `${fx(kw, 4)} K × 1024 × ${fx(b, 3)} bits = <b>${P.memBits(kw, b).toLocaleString('en-US')} bits</b> (${(P.memBits(kw, b) / 8).toLocaleString('en-US')} bytes)`;
  $('#cszo').innerHTML = `<b>${P.sizeClass(nv('csz') ?? 0)}</b>`;
}
$('#pcalc').addEventListener('input', calcRun);

// ---------- tabs ----------
function tab(t){
  st.tab = t; EC.store.set('plc', st);
  $$('#ptabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === t)));
  $('#plad').hidden = t !== 'lad'; $('#ppid').hidden = t !== 'pid'; $('#pcalc').hidden = t !== 'calc';
  if (t !== 'lad') run(false);
}
$('#ptabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) tab(b.dataset.t); });
$('#psrc').value = st.src || PRESETS[0][1];
$('#pspd').value = String(st.speed || 1);
compile(); pidForm(); calcPage(); tab(st.tab || 'lad');
EC.plc = {show: () => { if (st.tab === 'lad') drawLadder(); }, run, load: src => { $('#psrc').value = src; inputs.fill(0); compile(); }, input: setIn, get: a => P.get(m, a), tick: (dt = 0.1, n = 1) => { for (let k = 0; k < n; k++) hot = P.scan(prog, m, dt, inputs); refreshIO(); drawLadder(); drawInfo(); }, PRESETS, tab, pid: x => { pv = x; pidForm(); }, prog: () => prog};
})();
