/* Electric circuits app: draw a DC circuit on the grid, get the step-by-step solution in the course's method
   (Nodal / Mesh / Thévenin–Norton / Superposition / Series–parallel). Engine: elecsolve.js */
(function(){
'use strict';
const {$, esc} = EC, X = EC.esolve, S = X.S;
const v = $('#v-elec');
const UNIT = {R: 'Ω', V: 'V', I: 'A', C: 'F', L: 'H', POT: 'Ω'};
const DEFV = {R: '10', V: '10', I: '1', C: '10u', L: '10m', POT: '10k'};
const TW3 = t => TWO[t] || X.THREE[t]; // anything with pins that rotates
// diode kinds: forward drop, breakdown, symbol
const DK = {diode: ['Diode', 0.7], zener: ['Zener', 0.7, 5.1], schottky: ['Schottky', 0.3], led: ['LED', 2], photo: ['Photodiode', 0.7], laser: ['Laser diode', 1.8], tvs: ['TVS', 0.7, 6.8], varactor: ['Varactor', 0.7]};
const PAL = [
  ['R', 'Resistor', '<path d="M1 10h6l2-5 3 10 3-10 3 10 3-10 3 10 2-5h6"/>'],
  ['V', 'V source', '<path d="M1 10h10M25 10h10"/><circle cx="18" cy="10" r="7"/><path d="M13.5 10h3M15 8.5v3M19.5 10h3"/>'],
  ['I', 'I source', '<path d="M1 10h10M25 10h10"/><circle cx="18" cy="10" r="7"/><path d="M14 10h8M19 7l3 3-3 3"/>'],
  ['G', 'Dependent', '<path d="M1 10h9M26 10h9M18 2l8 8-8 8-8-8z"/><path d="M14.5 10h7M18.5 7.5l3 2.5-3 2.5"/>'],
  ['C', 'Capacitor', '<path d="M1 10h14M21 10h14M15 3v14M21 3v14"/>'],
  ['L', 'Inductor', '<path d="M1 12h5a3.5 3.5 0 0 1 6 0a3.5 3.5 0 0 1 6 0a3.5 3.5 0 0 1 6 0a3.5 3.5 0 0 1 6 0h5"/>'],
  ['SW', 'Switch', '<path d="M1 13h9M26 13h9M12 13l13-8"/><circle cx="11" cy="13" r="1.8"/><circle cx="25" cy="13" r="1.8"/>'],
  ['OA', 'Op-amp', '<path d="M10 1v18l17-9zM1 5.5h9M1 14.5h9M27 10h8"/><path d="M12 5.5h3M12 14.5h3M13.5 13v3" style="stroke-width:1.2"/>'],
  ['D', 'Diode', '<path d="M1 10h10M25 10h10M11 3v14l13-7zM24 3v14"/>'],
  ['Q', 'BJT', '<circle cx="20" cy="10" r="8.5"/><path d="M4 10h12M16 4v12M16 7l8-5M16 13l8 5M24 18l-4.5-.5 2-3z"/>'],
  ['M', 'MOSFET', '<path d="M3 13h11M14 5v8M17 4v3M17 8.5v3M17 13v3M17 5.5h8V1M17 14.5h8v4M17 10h8v4.5M19 10l3-2v4z"/>'],
  ['POT', 'Potentiometer', '<path d="M1 12h6l2-5 3 10 3-10 3 10 3-10 3 10 2-5h6M18 1v7M16 5l2 3 2-3"/>'],
  ['XF', 'Transformer', '<path d="M1 2h9M1 18h9M35 2h-9M35 18h-9M10 2a4 4 0 0 1 0 5.3a4 4 0 0 1 0 5.4a4 4 0 0 1 0 5.3M26 2a4 4 0 0 0 0 5.3a4 4 0 0 0 0 5.4a4 4 0 0 0 0 5.3M16.5 2v16M19.5 2v16"/>'],
  ['AM', 'Ammeter', '<path d="M1 10h10M25 10h10"/><circle cx="18" cy="10" r="7"/><path d="M15 13l3-7 3 7M16.2 11h3.6" style="stroke-width:1.3"/>'],
  ['VM', 'Voltmeter', '<path d="M1 10h10M25 10h10"/><circle cx="18" cy="10" r="7"/><path d="M15 6l3 7 3-7" style="stroke-width:1.3"/>'],
  ['GND', 'Ground', '<path d="M18 1v9M9 10h18M12 14h12M15 18h6"/>'],
  ['T', 'Terminal a/b', '<path d="M1 10h12"/><circle cx="17" cy="10" r="4"/><path d="M24 4l6 12M30 4l-6 12" style="stroke-width:0"/>'],
  ['W', 'Wire', '<path d="M2 16h12V4h20"/><circle cx="2" cy="16" r="2"/><circle cx="34" cy="4" r="2"/>']
];
const METHODS = [['nodal', 'Nodal'], ['mesh', 'Mesh'], ['thevenin', 'Thévenin'], ['superposition', 'Superposition'], ['seriesParallel', 'Series/Parallel'], ['sourceTransform', 'Source transformation'], ['transient', 'Transient (RC, RL, RLC)'], ['ac', 'AC (phasors)'], ['sim', 'Time simulation']];
const DEPT = {E: 'VCVS  v = k·vx', H: 'CCVS  v = k·ix', G: 'VCCS  i = k·vx', F: 'CCCS  i = k·ix'};

v.innerHTML = `<div class="cbar"><div class="ctool">${PAL.map(([t, n, s]) => `<button class="pal" data-t="${t}" aria-pressed="false" title="${n}"><svg viewBox="0 0 36 20">${s}</svg>${n}</button>`).join('')}
 </div><div class="cact">
 <button class="btn sm ub" id="eundo" title="Undo (Ctrl+Z)" disabled><svg viewBox="0 0 24 24" class="bi"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>Undo</button><button class="btn sm ub" id="eredo" title="Redo (Ctrl+Y)" disabled><svg viewBox="0 0 24 24" class="bi"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>Redo</button><button class="btn sm" id="enet" title="Type the circuit as a netlist">Netlist</button><button class="btn sm" id="elib" title="Search every component: description, formula, place it">Library</button><button class="btn sm" id="efit">Fit</button><button class="btn sm" id="eclr">Clear All</button><button class="btn sm" id="espice" title="Export a SPICE netlist (ngspice, LTspice)">SPICE</button>
 <select class="inp" id="epre" aria-label="Load a lecture example" style="width:auto;min-width:180px;flex:none;min-height:38px;font-size:14px"><option value="">Lecture Examples…</option>
  <option value="sp">Series/Parallel + division</option><option value="nodal">Nodal: 3.1 A / −1.4 A</option><option value="supernode">Supernode (10 V between two nodes)</option><option value="mesh">Mesh: 42 V / 10 V</option><option value="smesh">Supermesh: shared 7 A source</option><option value="thev">Thévenin with a dependent source (vx/4)</option><option value="bridge">Wheatstone bridge</option><option value="lab">Lab circuit (9 V + 3.7 V)</option><option value="dclc">DC steady state: L short, C open (energy)</option><option value="rc">RC: switch opens, C discharges</option><option value="rcc">RC: switch closes, C charges</option><option value="rl">RL: switch closes, current builds up</option><option value="rlc">Series RLC: switch closes (underdamped)</option><option value="acrlc">AC: series RLC, 230 V 50 Hz</option><option value="srct">Source transformation: 12 V + 3 A</option><option value="opsat">Op-amp that saturates (±12 V supply)</option><option value="opinv">Op-amp: inverting amplifier</option><option value="opnon">Op-amp: non-inverting amplifier</option><option value="capeq">Capacitors in series/parallel (Ceq)</option><option value="diode">Diode + resistor</option><option value="zener">Zener regulator (5.1 V)</option><option value="led">LED with series resistor</option><option value="bjt">NPN common emitter (β = 100)</option><option value="nmos">NMOS with drain resistor</option><option value="ntc">Thermistor (NTC) divider + voltmeter</option><option value="pot">Potentiometer divider</option><option value="meters">Ammeter, voltmeter &amp; fuse</option><option value="xfmr">Transformer: 230 V to 12 V (AC)</option><option value="supply">Transformer, bridge and capacitor (time)</option><option value="ceamp">Common-emitter amplifier: small signal</option><option value="schmitt">Op-amp square-wave oscillator (time)</option><option value="buck">Buck converter 12 V to 6 V (time)</option><option value="slew">Slew rate of a real op-amp (time)</option></select>
</div></div>
<div class="ewrap"><div class="ecv"><svg id="esvg" class="full"><defs><pattern id="egrid" width="${S}" height="${S}" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="1.3" style="fill:var(--grid2)"/><circle cx="${S}" cy="0" r="1.3" style="fill:var(--grid2)"/><circle cx="0" cy="${S}" r="1.3" style="fill:var(--grid2)"/><circle cx="${S}" cy="${S}" r="1.3" style="fill:var(--grid2)"/></pattern>
  <marker id="earr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" style="fill:var(--g2)"/></marker><radialGradient id="eglw"><stop offset="0" stop-color="#ffd75e"/><stop offset=".35" stop-color="#ffc93d" stop-opacity=".55"/><stop offset="1" stop-color="#ffc93d" stop-opacity="0"/></radialGradient></defs>
  <rect x="-20000" y="-20000" width="40000" height="40000" fill="url(#egrid)"/><g id="ew"></g><g id="eglow" style="pointer-events:none"></g><g id="ep"></g><g id="eflow" style="pointer-events:none"></g><g id="eann"></g><g id="eghost" style="opacity:.5;pointer-events:none"></g><g class="fxlayer"></g><path id="etmp" class="ew" style="stroke-dasharray:6 5;stroke:var(--sel)" d=""/></svg>
  <div class="ehint" id="ehint"></div><div class="efab row" id="efab" hidden></div></div>
 <aside class="esd"><div id="eprop" class="eprop"></div>
  <label class="emsel phonly">Method <select class="inp" id="emsel" aria-label="Method">${METHODS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
  <div class="tabs" id="etabs" role="tablist">${METHODS.map(([k, n]) => `<button role="tab" data-m="${k}" aria-selected="false">${n}</button>`).join('')}</div>
  <div class="eopt" id="eopt"><label data-for="sym"><input type="checkbox" id="esym"> Show symbols (R<sub>1</sub>, V<sub>1</sub>…) instead of numbers</label>
   <label data-for="load" hidden>Load R<sub>L</sub> <select class="inp" id="eload" aria-label="Load resistor" style="width:auto"></select></label>
   <label data-for="ac" hidden>f (Hz) <input class="inp" id="efreq" inputmode="decimal" autocomplete="off" style="width:84px"></label><label data-for="ac" hidden>Values are <select class="inp" id="erms"><option value="1">RMS</option><option value="">peak</option></select></label>
   <label data-for="sim" hidden>Time to show (s) <input class="inp" id="esT" placeholder="auto" autocomplete="off" style="width:84px"></label><label data-for="sim" hidden><input type="checkbox" id="esz"> start with every C and L empty</label>
   <label data-for="mesh" hidden>Mesh current names <input class="inp" id="emn" placeholder="i1, i2, i3" autocomplete="off" spellcheck="false" style="width:120px"></label></div>
  <div class="scroll eout" id="eoutw"><div id="esh"></div><div id="eout"></div><details class="echk nocopy" id="echk" hidden><summary>Check my equations</summary><p class="nt" id="echkh"></p><textarea class="inp" id="echkt" rows="3" spellcheck="false" autocomplete="off" aria-label="Your equations, one per line"></textarea><div id="echkr" role="status"></div></details></div></aside></div>`;

const SPL = EC.fx.split(v.querySelector('.ewrap'), v.querySelector('.ecv'), 'elec', 'Answers & Steps');
const svg = $('#esvg'), gw = $('#ew'), gp = $('#ep'), ga = $('#eann'), tmp = $('#etmp');
let meth = EC.store.get('elec.m', 'nodal'), sym = EC.store.get('elec.sym', false);
let C = EC.store.get('elec', null) || preset('nodal');
let sel = null, arm = null, cam = {x: -60, y: -60, z: 1}, nid = 1;
const reId = () => { nid = 1; C.parts.forEach(p => nid = Math.max(nid, p.id + 1)); C.wires.forEach(w => nid = Math.max(nid, w.id + 1)); };
reId();
// every change is saved and recorded for Undo / Redo (typing in a field merges into one step)
const H = EC.hist(() => ({parts: C.parts, wires: C.wires, load: C.load || null, target: C.target || null}), st => { C = st; reId(); sel = null; EC.store.set('elec', C); delete $('#eprop').dataset.pid; render(); }, h => { $('#eundo').disabled = !h.canUndo; $('#eredo').disabled = !h.canRedo; });
const save = merge => { EC.store.set('elec', C); H.commit(merge); };
const snap = () => {}; // kept for the call sites: the step is recorded when the change is saved
const part = id => C.parts.find(p => p.id === id);
const g = x => Math.round(x / S) * S;
const TWO = X.TWO;

// ---------- drawing ----------
const ZIG = 'M0 -40V-24L8 -20L-8 -12L8 -4L-8 4L8 12L-8 20L0 24V40';
const ARROW = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1), h = (d) => `${(x2 - 6 * Math.cos(a + d)).toFixed(1)} ${(y2 - 6 * Math.sin(a + d)).toFixed(1)}`; return `M${x1} ${y1}L${x2} ${y2}M${h(0.5)}L${x2} ${y2}L${h(-0.5)}`; };
let FL = null; const shut = p => FL ? FL.closed(p) : !!p.closed; // the switch as it stands now
function body(p){
  const t = p.t, dep = X.DEP[t], vt = X.VT[t], lk = p.look || '';
  const eb = (d, c = '') => `<path class="eb${c}" d="${d}"/>`;
  if (t === 'R'){
    if (lk === 'lamp') return eb('M0 -40V-16M0 16V40M-11 -11L11 11M11 -11L-11 11') + '<circle class="eb" r="16"/>';
    if (lk === 'motor') return eb('M0 -40V-16M0 16V40M-8 7V-7L0 2L8 -7V7') + '<circle class="eb" r="16"/>';
    if (lk === 'spk') return eb('M0 -40V-10H-8V10H0V40M-8 -10L-20 -20V20L-8 10');
    if (lk === 'heat') return eb('M0 -40V-20H-10V20H0V40M-10 -12H10M-10 -4H10M-10 4H10M-10 12H10M10 -20V20');
    let s = eb(ZIG);
    if (lk === 'var') s += eb(ARROW(-16, 16, 16, -16), ' thin');
    if (lk === 'therm') s += eb('M-18 18H-10L12 -16', ' thin');
    if (lk === 'ldr') s += eb(ARROW(-30, -22, -14, -10) + ARROW(-30, -6, -14, 6), ' thin');
    if (lk === 'vdr') s += eb('M-16 16L-10 16L12 -16', ' thin') + eb('M-16 12V20', ' thin');
    return s;
  }
  if (t === 'POT') return eb(ZIG) + eb(ARROW(40, 0, 11, 0), ' thin');
  if (t === 'C'){
    if (lk === 'pol') return eb('M0 -40V-6M-16 -6H16M-16 10Q0 2 16 10M0 6V40') + eb('M8 -15h7M11.5 -18.5v7', ' thin');
    return eb('M0 -40V-6M-16 -6H16M-16 6H16M0 6V40') + (lk === 'var' ? eb(ARROW(-16, 16, 16, -16), ' thin') : '');
  }
  if (t === 'L'){
    const coil = eb('M0 -40V-24a6 6 0 0 1 0 12a6 6 0 0 1 0 12a6 6 0 0 1 0 12a6 6 0 0 1 0 12V40');
    if (lk === 'core') return coil + eb('M-6 -24V24M-10 -24V24', ' thin');
    if (lk === 'ferrite') return coil + `<path class="eb thin" d="M-6 -24V24M-10 -24V24" style="stroke-dasharray:4 3"/>`;
    return coil + (lk === 'var' ? eb(ARROW(-14, 18, 18, -18), ' thin') : '');
  }
  if (t === 'D'){
    const k = p.dk || 'diode';
    let s = eb('M0 -40V-10M0 10V40') + eb('M-13 -10H13L0 10Z');
    s += k === 'zener' || k === 'tvs' ? eb('M-17 14L-13 10H13L17 6') : k === 'schottky' ? eb('M-17 7V10H17V13M-17 7h-3M17 13h3') : eb('M-13 10H13');
    if (k === 'varactor') s += eb('M-13 15H13');
    if (k === 'led' || k === 'laser') s += eb(ARROW(14, -2, 26, -12) + ARROW(14, 8, 26, -2), ' thin');
    if (k === 'photo') s += eb(ARROW(28, -14, 16, -4) + ARROW(28, -4, 16, 6), ' thin');
    return s;
  }
  if (t === 'AM' || t === 'VM') return eb('M0 -40V-17M0 17V40') + '<circle class="eb" r="17"/>' + eb(t === 'AM' ? 'M-6 7L0 -8L6 7M-3.5 2H3.5' : 'M-6 -8L0 8L6 -8', ' thin');
  if (t === 'FU') return eb('M0 -40V40') + eb('M-7 -18H7V18H-7Z');
  if (t === 'Q'){
    const f = p.pol === 'pnp';
    return eb('M-40 0H-14M-14 -16V16M-14 -7L0 -22V-40M-14 7L0 22V40') + `<circle class="eb thin" cx="-5" r="25" style="fill:none"/>` +
      `<path class="eb thin" style="fill:var(--ink)" d="${f ? 'M-11 10L-3.3 12.4L-9.2 17.8Z' : 'M-2 20L-3.8 12.2L-9.7 17.6Z'}"/>` + (lk === 'photo' ? eb(ARROW(-44, -30, -28, -16), ' thin') : '');
  }
  if (t === 'M'){
    const pc = p.ch === 'p';
    if (lk === 'jfet') return eb('M-40 0H-12M-12 -18V18M-12 -12H0V-40M-12 12H0V40') + `<path class="eb thin" style="fill:var(--ink)" d="${pc ? 'M-26 0L-19 -4L-19 4Z' : 'M-13 0L-20 -4L-20 4Z'}"/>`;
    return eb('M-40 0H-18M-18 -16V16M-12 -18V-10M-12 -4V4M-12 10V18M-12 -14H0V-40M-12 14H0V40M-12 0H0V14') + `<path class="eb thin" style="fill:var(--ink)" d="${pc ? 'M-1 0L-8 -4L-8 4Z' : 'M-11 0L-4 -4L-4 4Z'}"/>`;
  }
  if (t === 'SW') return `<path class="eb" d="M0 -40V-20M0 20V40"/><path class="eb blade" d="M0 16L6 -19"${shut(p) ? '' : ' transform="rotate(-47 0 16)"'}/><circle class="eb thin" cy="-16" r="4.5"/><circle class="eb thin" cy="16" r="4.5"/>` +
    (p.tog ? `<path class="eb thin" d="${p.closed ? 'M-4 -6A14 14 0 0 0 -15 2M-15 2l1-6M-15 2l5-2' : 'M-20 -4A18 18 0 0 1 -6 -14M-6 -14l-6 0M-6 -14l-2 5'}"/>` : '');
  if (t === 'XF') return eb('M-40 -40H-16V-30a7 7.5 0 0 1 0 15a7 7.5 0 0 1 0 15a7 7.5 0 0 1 0 15a7 7.5 0 0 1 0 15V40H-40M40 -40H16V-30a7 7.5 0 0 0 0 15a7 7.5 0 0 0 0 15a7 7.5 0 0 0 0 15a7 7.5 0 0 0 0 15V40H40M-3 -32V32M3 -32V32') + `<circle cx="-25" cy="-28" r="3.2" style="fill:var(--ink)"/><circle cx="25" cy="${p.rev ? 28 : -28}" r="3.2" style="fill:var(--ink)"/>`;
  if (t === 'OA'){ const f = p.flip ? -1 : 1; return `<path class="eb" d="M-50 -60L-50 60L50 0ZM-80 ${-40 * f}H-50M-80 ${40 * f}H-50M50 0H80"/>`; }
  if (t === 'V' && (lk === 'bat' || lk === 'cell')) return eb('M0 -40V-6M-16 -6H16M0 6V40') + eb('M-8 6H8', '') + (lk === 'cell' ? eb(ARROW(-32, -24, -20, -12) + ARROW(-32, -10, -20, 2), ' thin') : '');
  let s = dep ? '<path class="eb" d="M0 -40V-20M0 20V40M0 -20L20 0L0 20L-20 0Z"/>' : '<path class="eb" d="M0 -40V-17M0 17V40"/><circle class="eb" r="17"/>';
  if (!vt) s += '<path class="eb" d="M0 -10V10M-5 4L0 10L5 4"/>';
  return s;
}
function upright(p){ // + / − marks and labels that must not rotate
  const r = p.rot || 0, P = (dx, dy) => { const [a, b] = X.rot(dx, dy, r); return [p.x + a, p.y + b]; };
  let s = '';
  if (X.VT[p.t] && !(p.look === 'bat' || p.look === 'cell')){ const [a, b] = P(0, -8), [c, d] = P(0, 9); s += `<path class="eb thin" d="M${a - 4} ${b}h8M${a} ${b - 4}v8M${c - 4} ${d}h8"/>`; }
  if (p.look === 'bat' || p.look === 'cell'){ const [a, b] = P(-12, -18); s += `<path class="eb thin" d="M${a - 4} ${b}h8M${a} ${b - 4}v8"/>`; }
  if (p.t === 'Q' || p.t === 'M' || p.t === 'POT'){
    const fx = p.flip ? -1 : 1, pot = p.t === 'POT', [lx, ly] = P(pot ? -24 * fx : 30 * fx, -6), anc = r % 2 === 0 ? ((fx < 0) !== pot ? 'end' : 'start') : 'start';
    return s + `<text class="elab" x="${lx}" y="${ly}" text-anchor="${anc}">${esc(p.lab)}</text><text class="eval" x="${lx}" y="${ly + 15}" text-anchor="${anc}">${valTxt(p)}</text>`;
  }
  if (p.t === 'XF') return `<text class="elab" x="${p.x}" y="${p.y - 50}" text-anchor="middle">${esc(p.lab)} <tspan class="eval">${valTxt(p)}</tspan></text>`;
  const vert = r % 2 === 0, unitTxt = TWO[p.t] ? valTxt(p) : '';
  if (p.t === 'GND') return `<path class="eb" d="M${p.x} ${p.y}v10M${p.x - 14} ${p.y + 10}h28M${p.x - 9} ${p.y + 16}h18M${p.x - 4} ${p.y + 22}h8"/>`;
  if (p.t === 'OA'){
    const f = p.flip ? -1 : 1, [a, b] = P(-38, -40 * f), [c, d] = P(-38, 40 * f), [lx, ly] = r % 2 ? P(0, 0) : [p.x, p.y - 66];
    return `<text class="elab" x="${a}" y="${b + 5}" text-anchor="middle" style="font-size:17px">−</text><text class="elab" x="${c}" y="${d + 5}" text-anchor="middle" style="font-size:17px">+</text>` +
      (r % 2 ? `<text class="elab" x="${lx + 62}" y="${ly + 4}">${esc(p.lab)}</text>` : `<text class="elab" x="${lx}" y="${ly}" text-anchor="middle">${esc(p.lab)}</text>`);
  }
  if (p.t === 'T') return `<circle class="eb" cx="${p.x}" cy="${p.y}" r="6" style="fill:var(--panel)"/><text class="elab" x="${p.x + 10}" y="${p.y - 8}" style="font-size:16px">${esc(p.lab || '?')}</text>`;
  const L = esc(p.lab);
  if (vert){ const o = X.DEP[p.t] ? 26 : 24; s += `<text class="elab" x="${p.x + o}" y="${p.y - 3}">${L}</text><text class="eval" x="${p.x + o}" y="${p.y + 13}">${unitTxt}</text>`; }
  else s += `<text class="elab" x="${p.x}" y="${p.y - 24}" text-anchor="middle">${L} <tspan class="eval">${unitTxt}</tspan></text>`;
  return s;
}
function valTxt(p){
  if (p.t === 'SW') return p.tog ? 't=0' : '';
  if (p.t === 'D'){ const k = DK[p.dk || 'diode'] || DK.diode; return esc(p.sub || k[0]) + (p.vz && (p.dk === 'zener' || p.dk === 'tvs') ? ` ${esc(p.vz)} V` : ''); }
  if (p.t === 'Q') return `${p.pol === 'pnp' ? 'PNP' : 'NPN'} β=${esc(p.beta || 100)}`;
  if (p.t === 'M') return `${p.look === 'jfet' ? 'JFET' : p.ch === 'p' ? 'PMOS' : 'NMOS'} V<tspan baseline-shift="sub" font-size="9">t</tspan>=${esc(p.vt || (p.ch === 'p' ? -2 : 2))}`;
  if (p.t === 'POT') return `${valOnly(p)} @${esc(p.pos == null ? 50 : p.pos)}%`;
  if (p.t === 'XF'){ const n = String(p.n == null ? '10:1' : p.n); return esc(n.includes(':') ? n : n + ':1'); }
  if (p.t === 'AM' || p.t === 'VM') return '';
  if (p.t === 'FU') return p.rating ? `${esc(p.rating)} A` : '';
  if ((p.t === 'V' || p.t === 'I') && p.wf && p.wf !== 'dc' && (meth === 'sim' || meth === 'ac')){ const A = X.unit(X.parseVal(p.amp) || 0, UNIT[p.t], 3), f = p.wf === 'step' ? '' : ' ' + X.unit(X.parseVal(p.fq) || 50, 'Hz', 3), d = X.parseVal(p.val); return `${d ? X.unit(d, UNIT[p.t], 3) + ' + ' : ''}${A} ${p.wf}${f}`; }
  if (p.model){ const v = X.effVal(p); return X.unit(v, p.model === 'tc' ? 'V' : 'Ω', 3) + (p.model === 'ldr' ? ` @${esc(p.lux || 10)}lx` : p.model === 'tc' || p.model ? ` @${esc(p.T == null ? 25 : p.T)}°C` : ''); }
  return valOnly(p);
}
function valOnly(p){
  if (X.DEP[p.t]){ const k = esc(p.k || '?'), q = X.VCTL[p.t] ? 'vx' : 'ix'; return `${k}·${q}`; }
  const s = String(p.val == null ? '' : p.val).trim();
  const m = s.match(/^([-+−]?\d*\.?\d+(?:e[-+]?\d+)?)\s*([pnuµmkKMG]?)$/i); // 10u → 10 µF, 4.7k → 4.7 kΩ
  if (m && UNIT[p.t]) return esc(m[1]) + ' ' + (m[2] === 'u' ? 'µ' : m[2] === 'K' ? 'k' : m[2]) + UNIT[p.t];
  return esc(s) + (/[a-zΩ]$/i.test(s) && !/[kKmMuµnpG]$/.test(s) ? '' : ' ' + UNIT[p.t]);
}
function wpath(w){ const s = X.wireSegs(w); if (!s.length) return ''; return `M${w.a.x} ${w.a.y}` + s.map(q => `L${q[1].x} ${q[1].y}`).join(''); }
let N = null, last = null;
let openN = 0, open = new Set();
function openPins(){ // pins that nothing else touches
  const hit = new Map(), add = q => hit.set(q.x + ',' + q.y, (hit.get(q.x + ',' + q.y) || 0) + 1);
  C.parts.forEach(p => X.pinsOf(p).forEach(add));
  const segs = []; C.wires.forEach(w => X.wireSegs(w).forEach(sg => segs.push(sg)));
  open = new Set();
  C.parts.forEach(p => { if (p.t === 'T') return; X.pinsOf(p).forEach(q => { const k = q.x + ',' + q.y; if (hit.get(k) > 1) return; if (segs.some(([a, b]) => a.x === b.x ? (q.x === a.x && q.y >= Math.min(a.y, b.y) && q.y <= Math.max(a.y, b.y)) : (q.y === a.y && q.x >= Math.min(a.x, b.x) && q.x <= Math.max(a.x, b.x)))) return; open.add(k); }); });
  openN = open.size;
}
function render(){
  openPins();
  gw.innerHTML = C.wires.map(w => `<path class="ew ${sel && sel.k === 'w' && sel.id === w.id ? 'sel' : ''}" d="${wpath(w)}"/><path class="hit" data-w="${w.id}" d="${wpath(w)}" style="stroke:transparent;stroke-width:16;fill:none"/>`).join('') + junctions();
  gp.innerHTML = C.parts.map(p => {
    const S0 = sel && sel.k === 'p' && sel.id === p.id, tw = TW3(p.t);
    const hit = (p.t === 'Q' || p.t === 'M' || p.t === 'POT' || p.t === 'XF') ? `<rect class="hit" x="${p.x - 44}" y="${p.y - 44}" width="88" height="88"/>` : p.t === 'OA' ? ((p.rot || 0) % 2 ? `<rect class="hit" x="${p.x - 62}" y="${p.y - 82}" width="124" height="164"/>` : `<rect class="hit" x="${p.x - 82}" y="${p.y - 62}" width="164" height="124"/>`) : tw ? (() => { const [a, b] = X.rot(22, 44, p.rot || 0); return `<rect class="hit" x="${p.x - Math.abs(a)}" y="${p.y - Math.abs(b)}" width="${2 * Math.abs(a)}" height="${2 * Math.abs(b)}"/>`; })() : `<circle class="hit" cx="${p.x}" cy="${p.y + 8}" r="18"/>`;
    const pins = X.pinsOf(p).map(q => open.has(q.x + ',' + q.y) ? `<circle class="epin open" cx="${q.x}" cy="${q.y}" r="5.5"/>` : `<circle class="epin" cx="${q.x}" cy="${q.y}" r="3"/>`).join('');
    const tag = ((meth === 'thevenin' || meth === 'sourceTransform') && curLoad === p.id) ? `<text class="etag" x="${p.x}" y="${p.y + ((p.rot || 0) % 2 ? 34 : 4)}" text-anchor="middle" dx="${(p.rot || 0) % 2 ? 0 : -30}">R<tspan baseline-shift="sub" font-size="9">L</tspan></text>` : (meth === 'superposition' && C.target === p.id) ? `<text class="etag" x="${p.x}" y="${p.y + ((p.rot || 0) % 2 ? 34 : 4)}" text-anchor="middle" dx="${(p.rot || 0) % 2 ? 0 : -30}">★</text>` : '';
    return `<g class="epart ${S0 ? 'sel' : ''} ${((meth === 'thevenin' || meth === 'sourceTransform') && curLoad === p.id) ? 'load' : ''}${EC.fx.glowAttr('e' + p.id)}" data-p="${p.id}">${hit}${tw ? `<g transform="translate(${p.x} ${p.y}) rotate(${(p.rot || 0) * 90})${p.flip && p.t !== 'OA' ? ' scale(-1 1)' : ''}">${body(p)}</g>` : ''}${upright(p)}${pins}${tag}</g>`;
  }).join('');
  props();
  placeFab();
  schedule();
}
function junctions(){
  const cnt = new Map(), add = (p, n = 1) => cnt.set(p.x + ',' + p.y, (cnt.get(p.x + ',' + p.y) || 0) + n);
  const segs = []; C.wires.forEach(w => X.wireSegs(w).forEach(s => segs.push(s)));
  segs.forEach(s => { add(s[0]); add(s[1]); });
  C.parts.forEach(p => X.pinsOf(p).forEach(q => add(q)));
  const keys = [...cnt.keys()];
  keys.forEach(k => { const [x, y] = k.split(',').map(Number); segs.forEach(([a, b]) => { const inside = a.x === b.x ? (x === a.x && y > Math.min(a.y, b.y) && y < Math.max(a.y, b.y)) : (y === a.y && x > Math.min(a.x, b.x) && x < Math.max(a.x, b.x)); if (inside) add({x, y}, 2); }); });
  // L-corners count as 2 already (two segment ends) – only real junctions (≥3) get a dot
  return keys.filter(k => cnt.get(k) >= 3).map(k => { const [x, y] = k.split(','); return `<circle class="ejn" cx="${x}" cy="${y}" r="4.5"/>`; }).join('');
}
// ---------- annotations from the solution ----------
function annotate(res){
  let s = '';
  if (!N) { ga.innerHTML = ''; return; }
  // controlling-variable marks
  N.ctrls.forEach(q => {
    if (!q.c.pa) return;
    const a = q.c.pa, b = q.c.pb, vert = a.x === b.x, o = 14;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (q.kind === 'v') s += vert ? `<text class="ectl" x="${a.x - 9}" y="${a.y + 20}" text-anchor="end">+</text><text class="ectl" x="${b.x - 9}" y="${b.y - 8}" text-anchor="end">−</text><text class="ectl" x="${mx + 24}" y="${my + 30}">${q.name.replace('x', 'ₓ')}</text>`
      : `<text class="ectl" x="${a.x + 12}" y="${a.y + 22}" text-anchor="middle">+</text><text class="ectl" x="${b.x - 12}" y="${b.y + 22}" text-anchor="middle">−</text><text class="ectl" x="${mx}" y="${my + 26}" text-anchor="middle">${q.name.replace('x', 'ₓ')}</text>`;
    else { const dx = vert ? -16 : 0, dy = vert ? 0 : 16; s += `<path class="ectla" d="M${a.x + dx + (vert ? 0 : 12)} ${a.y + dy + (vert ? 12 : 0)}L${b.x + dx - (vert ? 0 : 12)} ${b.y + dy - (vert ? 12 : 0)}" marker-end="url(#earr)"/><text class="ectl" x="${mx + dx * 1.6}" y="${my + dy * 1.9 + 4}" text-anchor="middle">${q.name.replace('x', 'ₓ')}</text>`; }
  });
  if (meth === 'mesh' && res && res.M){
    res.M.forEach((m, i) => {
      const r = Math.max(10, Math.min(18, Math.sqrt(m.A) / 6)), x = m.cx, y = m.cy;
      const val = last.mesh && isFinite(last.mesh[i]) ? X.unit(last.mesh[i], 'A') : '';
      s += `<path class="emesh" d="M${x - r} ${y}A${r} ${r} 0 1 1 ${x} ${y + r}" marker-end="url(#earr)"/><text class="emt" x="${x}" y="${y + 5}" text-anchor="middle">${mnames()[i] ? esc(mnames()[i]) : `i<tspan baseline-shift="sub" font-size="10">${m.n}</tspan>`}</text>${val ? `<text class="emv" x="${x}" y="${y + r + 16}" text-anchor="middle">${val}</text>` : ''}`;
    });
  } else if (res && res.nm){
    const ref = res.ref;
    N.nodes.forEach((n, k) => {
      const p = n.top; if (!p) return;
      const lab = k === ref ? (N.ref == null ? 'ref (0 V)' : '') : `v${res.nm[k]}`;
      if (!lab) return;
      const val = res.R && k !== ref ? ' = ' + X.unit(res.R.v[k], 'V') : '';
      s += `<g class="enode"><circle cx="${p.x}" cy="${p.y}" r="5"/><text x="${p.x + 8}" y="${p.y - 9}">${lab.replace(/^v(\d+)$/, 'v<tspan baseline-shift="sub" font-size="10">$1</tspan>')}<tspan class="emv">${val}</tspan></text></g>`;
    });
  }
  // meter readings beside ammeters / voltmeters, devices' state tag
  (last && last.st || []).forEach(q => { if (q.s.t !== 'AM' && q.s.t !== 'VM') return; const p = part(q.s.id); if (!p) return;
    const x = q.s.t === 'VM' ? q.v : q.i; if (!isFinite(x)) return; const hz = (p.rot || 0) % 2;
    s += `<text class="emtr" data-m="${p.id}" data-u="${q.s.t === 'VM' ? 'V' : 'A'}" x="${p.x + (hz ? 0 : 24)}" y="${p.y + (hz ? -42 : 13)}" text-anchor="${hz ? 'middle' : 'start'}">${X.unit(x, q.s.t === 'VM' ? 'V' : 'A')}</text>`; });
  ga.innerHTML = s;
}
// ---------- solving ----------
let tmr = 0;
// Thévenin needs a load: the one tapped or picked, else terminals a–b, else the resistor named RL, else the rightmost one
const loads = () => N.el.filter(e => e.t === 'R' && !e.hide && C.parts.some(p => p.id === e.id));
function loadNow(){ const L = loads(); if (C.load && L.some(e => e.id === C.load)) return C.load; if (N.term.a != null && N.term.b != null) return null;
  const rl = L.find(e => /^r_?(l|load|out|o)$/i.test(e.lab)); if (rl) return rl.id; const ps = L.map(e => part(e.id)).sort((p, q) => q.x - p.x || q.y - p.y);
  for (const p of ps) try { const r = X.thevenin(N, {load: p.id}); if (isFinite(r.Vt)) return p.id; } catch (e){} return ps.length ? ps[0].id : null; }
let curLoad = null;
function schedule(){ clearTimeout(tmr); tmr = setTimeout(solve, meth === 'sim' ? 220 : 40); }
function solve(){
  if (!v.classList.contains('act')) return;
  N = X.build(C);
  const o = {sym, names: mnames(), f: X.parseVal(freq), rms};
  if (meth === 'ac') o.target = sel && sel.k === 'p' ? sel.id : null;
  { const was = curLoad; curLoad = meth === 'sourceTransform' || meth === 'thevenin' ? loadNow() : null; if (curLoad) o.load = curLoad; if (was !== curLoad){ render(); return; } }
  if (meth === 'superposition') o.target = C.target && N.el.some(e => e.id === C.target) ? C.target : null;
  let res;
  // Series/Parallel with no sources and terminals a, b: equivalent R, C or L between them
  const eqMode = meth === 'seriesParallel' && C.parts.some(p => p.t === 'T') && !C.parts.some(p => (X.ACT[p.t] && p.t !== 'R') || p.t === 'OA' || X.NL[p.t]);
  try {
    if (meth === 'transient') res = X.transient(C, o);
    else if (meth === 'ac') res = X.ac(C, o);
    else if (meth === 'sim'){ const T = X.parseVal(simT); res = X.simulate(C, {T: T > 0 ? T : 0, zero: simZ, show: simShow, target: sel && sel.k === 'p' ? sel.id : null}); simW = res.sim ? res : null; }
    else if (eqMode){ N = X.build(C, {all: true}); res = X.equivalent(N); res.eqMode = true; }
    else res = X[meth](N, o);
  } catch (err) { res = {html: `<p class="nt err">Solver error: ${esc(err.message)}</p>`}; console.error(err); }
  last = {};
  try { last.dc = N.msgs.length ? null : X.dcSolve(N); } catch (e) { last.dc = null; }
  if (meth === 'mesh' && res.R && res.M){
    // mesh current values for the canvas = solved branch-consistent values
    last.mesh = meshValues(res, N);
  }
  $('#eout').innerHTML = answers(res) + extra() + res.html; last.res = res; optbar(); check();
  // nodal-type annotations for every method except mesh (they share node numbering)
  if (res.eqMode){ N = X.build(C); res.nm = null; }
  if ((meth === 'ac' || meth === 'sim') && res.N) N = res.N; // C and L stay parts here, so the nodes are numbered differently
  if (meth !== 'mesh' && meth !== 'ac' && meth !== 'sim' && !res.nm && N.el.length){ const r0 = X.pickRef(N), nn = X.nodeNames(N, r0.ref); res.nm = nn.nm; res.ref = r0.ref; if (!res.R) res.R = last.dc && last.dc.R; if (meth === 'thevenin') res.R = null; }
  if (res.ac) annotate(Object.assign({}, res, {R: null})); else annotate(res);
  hint(); FL.update();
}
// live answer card on top of the worked solution: the numbers first, the method's steps below
function answers(res){
  const u = X.unit, uu = (x, un) => isFinite(x) ? u(x, un) : 'undetermined', sid = sel && sel.k === 'p' ? sel.id : null, rows = [];
  const card = () => `<div class="eans">${rows.map(([h, l]) => `${h ? `<h4>${h}</h4>` : ''}<div class="ch">${l.filter(Boolean).join('')}</div>`).join('')}<p class="hint" style="margin:4px 0 0">Updates live as you edit the drawing.</p></div>`;
  if (res && res.eqMode){ if (isFinite(res.eq)) rows.push(['Equivalent between a and b', [`<span>${res.kind}<sub>eq</sub> = <b>${u(res.eq, {R: 'Ω', C: 'F', L: 'H'}[res.kind])}</b></span>`]]); return rows.length ? card() : ''; }
  if (meth === 'transient' && res && isFinite(res.tau)) rows.push(['First-order response (t > 0)', [`<span>${res.xs}(t) = <b>${res.xt} ${res.u}</b></span>`, `<span>τ = <b>${u(res.tau, 's')}</b></span>`, `<span>${res.xs}(0<sup>+</sup>) = <b>${u(res.x0, res.u)}</b></span>`, `<span>${res.xs}(∞) = <b>${u(res.xi, res.u)}</b></span>`, `<span>R<sub>th</sub> = <b>${u(res.Rt, 'Ω')}</b></span>`]]);
  if (meth === 'transient' && res && res.order === 2) rows.push([`Second-order response (${res.nmT})`, [...res.lines.map(l => `<span>${l}</span>`), `<span>α = <b>${X.num(res.al)} s⁻¹</b></span>`, `<span>ω<sub>0</sub> = <b>${X.num(res.w0)} rad/s</b></span>`, `<span>ζ = <b>${X.num(res.ze)}</b></span>`]]);
  if (meth === 'transient' && res && res.order > 2) rows.push([`Response of order ${res.order}`, [...res.lines.map(l => `<span>${l}</span>`), `<span>s = <b>${res.s.map(q => q.txt).join(', &nbsp;')}</b> (1/s)</span>`]]);
  if (meth === 'sim') return '';
  if (meth === 'ac'){ if (res && res.Zeq) rows.push(['Impedance between a and b', [`<span>Z = <b>${X.rect(res.Zeq, 'Ω')}</b> = <b>${X.pol(res.Zeq, 'Ω')}</b></span>`]]); if (res && res.rows) rows.push(['Node voltages (phasors)', res.rows.map(q => `<span>${q[0]} = <b>${q[1]}</b></span>`)]); if (res && isFinite(res.pf)) rows.push(['', [`<span>Power factor = <b>${X.num(res.pf)}</b></span>`]]); return rows.length ? card() : ''; }
  if (meth === 'sourceTransform' && res && isFinite(res.Vt)) rows.push(['Equivalent seen by the load', [`<span>V<sub>th</sub> = <b>${u(res.Vt, 'V')}</b></span>`, `<span>R<sub>th</sub> = <b>${u(res.Rt, 'Ω')}</b></span>`]]);
  if (!N || !N.el.length || N.msgs.length) return rows.length ? card() : '';
  const dc = last.dc || {}, full = dc.R || null, NL = dc.N || N;
  if (meth === 'thevenin' && res && isFinite(res.Vt)) rows.push(['Equivalent at a–b', [`<span>V<sub>th</sub> = <b>${u(res.Vt, 'V')}</b></span>`, `<span>R<sub>th</sub> = <b>${u(res.Rt, 'Ω')}</b></span>`, isFinite(res.In) ? `<span>I<sub>N</sub> = <b>${u(res.In, 'A')}</b></span>` : '', isFinite(res.Rt) && res.Rt > 0 ? `<span>P<sub>max</sub> (R<sub>L</sub> = R<sub>th</sub>) = <b>${u(res.Vt * res.Vt / (4 * res.Rt), 'W')}</b></span>` : '']]);
  if (meth === 'seriesParallel' && res && res.Req != null && isFinite(res.Req)) rows.push(['Equivalent', [`<span>R<sub>eq</sub> = <b>${u(res.Req, 'Ω')}</b></span>`]]);
  if (full){
    const r0 = X.pickRef(N), nn = X.nodeNames(N, r0.ref);
    const pre = meth === 'transient' ? 'Before t = 0 — ' : '';
    const i1 = i => { const t = X.sub(`${(mnames()[i] || 'i' + (i + 1))}`); return t; };
    if (meth === 'mesh' && last.mesh && last.mesh.length) rows.push(['Mesh currents', last.mesh.map((x, i) => `<span>${i1(i)} = <b>${u(x, 'A')}</b></span>`)]);
    if (meth === 'superposition' && res && res.tot) rows.push([`Sum of the contributions (${res.parts.map(q => X.sub(q[0]) + ' alone').join(' + ')})`, res.cols.map(([h, un], i) => `<span>${h} = ${res.parts.map(q => X.num(q[1][i])).join(' + ').replace(/\+ [−-]/g, '− ')} = <b>${u(res.tot[i], un)}</b></span>`)]);
    const small = meth === 'thevenin' || meth === 'sourceTransform', ld = small && curLoad ? N.el.find(e => e.id === curLoad) : null;
    if (small){ if (ld) rows.push([`With ${X.sub(ld.lab)} = ${u(ld.val, 'Ω')} connected`, [`<span>i = V<sub>th</sub>/(R<sub>th</sub> + ${X.sub(ld.lab)}) = <b>${u(Math.abs(full.I[ld.id]), 'A')}</b></span>`, `<span>v = <b>${u(Math.abs(full.Vd[ld.id]), 'V')}</b></span>`, `<span>P = <b>${u(full.I[ld.id] * full.Vd[ld.id], 'W')}</b></span>`]]); return rows.length ? card() : ''; }
    if (meth !== 'mesh' && meth !== 'superposition' && meth !== 'seriesParallel') rows.push([pre + 'Node voltages', nn.ord.map(k => `<span>v<sub>${nn.nm[k]}</sub> = <b>${u(full.v[k] - full.v[r0.ref], 'V')}</b></span>`)]);
    rows.push([pre + 'Each element (v<sub>ab</sub>, i a→b)', N.el.filter(e => !e.hide).map(e => `<span class="${e.id === sid ? 'on' : ''}">${X.sub(e.lab)}${e.t === 'OA' ? ' output' : ''}: <b>${u(full.Vd[e.id], 'V')}</b>, <b>${u(full.I[e.id], 'A')}</b></span>`)]);
    if (dc.op && dc.op.rd) rows.push(['Diodes &amp; transistors (DC operating point)', dc.op.rd.map(r => { const d = r.d, on = d.id === sid ? 'on' : '';
      const v = d.t === 'D' ? `V<sub>D</sub> = <b>${u(r.vd, 'V')}</b>, I<sub>D</sub> = <b>${u(r.id, 'A')}</b>` : d.t === 'Q' ? `I<sub>B</sub> = <b>${u(r.ib, 'A')}</b>, I<sub>C</sub> = <b>${u(r.ic, 'A')}</b>, V<sub>${d.pnp ? 'EC' : 'CE'}</sub> = <b>${u(r.vce, 'V')}</b>` : `I<sub>D</sub> = <b>${u(r.id, 'A')}</b>, V<sub>${d.pch ? 'SD' : 'DS'}</sub> = <b>${u(r.vds, 'V')}</b>`;
      return `<span class="${on}">${X.sub(d.lab)} (${X.sname(d, r.st)}): ${v}</span>`; })]);
    else if (dc.op && dc.op.fail) rows.push(['', ['<span class="err">No consistent state found for the diodes / transistors.</span>']]);
    const st = X.storage(NL, full);
    const mtr = st.filter(q => q.s.t === 'AM' || q.s.t === 'VM' || q.s.t === 'FU');
    if (mtr.length) rows.push(['Meters &amp; fuses', mtr.map(q => `<span class="${q.s.id === sid ? 'on' : ''}">${X.sub(q.s.lab)}${q.s.t === 'AM' ? ' reads' : q.s.t === 'VM' ? ' reads' : ''}: <b>${q.s.t === 'VM' ? uu(q.v, 'V') : uu(q.i, 'A')}</b>${q.blown ? ' <span class="err">exceeds its rating — it would blow</span>' : ''}</span>`)]);
    last.st = st;
    if (dc.sat && dc.sat.length) rows.push(['Op-amp supply', dc.sat.map(q => `<span class="err">${X.sub(q.lab)} saturates at ${u(q.v, 'V')} (it would need ${u(q.want, 'V')})</span>`)]);
    const lq = mtr.filter(q => q.s.rin && isFinite(q.v)); if (lq.length) rows.push(['Effect of the real meters', lq.map(q => { const id = loadErr(q.s.id, q.s.t); return isFinite(id) ? `<span>${X.sub(q.s.lab)}: ideal reading <b>${u(id, q.s.t === 'VM' ? 'V' : 'A')}</b>, loading error <b>${X.num(100 * ((q.s.t === 'VM' ? q.v : q.i) - id) / id, 3)}%</b></span>` : ''; })]);
    const st2 = st.filter(q => !(q.s.t === 'AM' || q.s.t === 'VM' || q.s.t === 'FU'));
    if (st2.length) rows.push([`${meth === 'transient' ? 'Before t = 0 — ' : ''}capacitors, inductors &amp; switches (DC steady state: C open, L short)${meth !== 'transient' && st2.some(q => q.s.t !== 'SW') ? ' — for what happens over time open the Transient tab' : ''}`, st2.map(q => `<span class="${q.s.id === sid ? 'on' : ''}">${X.sub(q.s.lab)}${q.s.t === 'SW' ? ` (${q.s.closed ? 'closed' : 'open'})` : ''}: ` +
      (q.s.t === 'C' ? `v = <b>${uu(q.v, 'V')}</b>, i = <b>0 A</b>, w = <b>${uu(q.w, 'J')}</b>` : q.s.t === 'L' ? `i = <b>${uu(q.i, 'A')}</b>, v = <b>0 V</b>, w = <b>${uu(q.w, 'J')}</b>` : q.s.closed ? `i = <b>${uu(q.i, 'A')}</b>, v = <b>0 V</b>` : `v = <b>${uu(q.v, 'V')}</b>, i = <b>0 A</b>`) + '</span>')]);
  } else if (meth !== 'transient') rows.push(['', ['<span class="err">The circuit as drawn has no unique solution yet (a floating part or an open loop). Connect every red pin to the circuit and add a ground.</span>']]);
  return rows.length ? card() : '';
}
function meshValues(res, N){
  // recover mesh currents from branch currents of elements that border exactly one mesh (or by least squares)
  const M = res.M, n = M.length, rows = [], rhs = [];
  N.el.forEach(e => {
    const r = new Array(n).fill(0); let any = false;
    M.forEach((m, i) => m.els.forEach(x => { if (x.e === e){ r[i] += x.d; any = true; } }));
    if (any){ rows.push(r); rhs.push(res.R.I[e.id]); }
  });
  // normal equations
  const A = Array.from({length: n}, (_, i) => Array.from({length: n}, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)));
  const b = Array.from({length: n}, (_, i) => rows.reduce((s, r, k) => s + r[i] * rhs[k], 0));
  try { const x = gauss(A, b); return x || []; } catch (e) { return []; }
}
function gauss(A, b){ const n = A.length, M = A.map((r, i) => [...r, b[i]]); for (let c = 0; c < n; c++){ let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-14) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++){ if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } } return M.map((r, i) => r[n] / r[i]); }
// ---------- extras under the answers: load line, sensor sweep ----------
function loadErr(id, t){ // the reading of the same meter if it were ideal
  try { const M = X.build({parts: C.parts.map(p => p.id === id ? Object.assign({}, p, {rin: ''}) : p), wires: C.wires}), R = X.dcSolve(M).R, q = X.storage(M, R).find(z => z.s.id === id); return t === 'VM' ? q.v : q.i; } catch (e){ return NaN; }
}
const SWP = {ntc: ['T', 0, 100, '°C'], ptc: ['T', 0, 100, '°C'], rtd: ['T', -50, 200, '°C'], tc: ['T', 0, 500, '°C'], ldr: ['lux', 1, 1000, 'lx', true]};
function extra(){
  let h = ''; if (meth === 'ac' || meth === 'transient' || meth === 'sim') return h;
  const op = last.dc && last.dc.op, p = sel && sel.k === 'p' ? part(sel.id) : null;
  if (op && op.rd && !op.fail){ const q = op.rd.filter(r => r.d.t === 'Q'), one = q.find(r => p && r.d.id === p.id) || (q.length === 1 ? q[0] : null); if (one){ try { const L = X.loadLine(N, op, one.d.id); if (L) h += L.html; } catch (e){ console.error(e); } } }
  if (p && SWP[p.model]){ const [k, a, b, un, lg] = SWP[p.model], pts = X.sweep(C, p.id, k, a, b, 60, lg);
    if (pts){ const lo = Math.min(...pts.map(q => q[1])), hi = Math.max(...pts.map(q => q[1])), W = 320, Hh = 160, x = v => 50 + (W - 62) * (lg ? Math.log(v / a) / Math.log(b / a) : (v - a) / (b - a)), y = v => Hh - 26 - (Hh - 42) * (hi > lo ? (v - lo) / (hi - lo) : .5), tx = (X0, Y0, t, an) => `<text x="${X0}" y="${Y0}" text-anchor="${an}">${t}</text>`;
      h += `<div class="st"><h4>${esc(p.lab)}: voltage across it against ${k === 'T' ? 'temperature' : 'light'}</h4><div class="eqvs"><div><svg class="eqv tplot" viewBox="0 0 ${W} ${Hh}"><path d="M50 12V${Hh - 26}H${W - 8}" style="fill:none"/><path d="${pts.map((q, i) => (i ? 'L' : 'M') + x(q[0]).toFixed(1) + ' ' + y(q[1]).toFixed(1)).join('')}" style="fill:none;stroke:var(--acc);stroke-width:2.2"/>${tx(46, y(hi) + 6, X.unit(hi, 'V', 3), 'end')}${hi > lo ? tx(46, y(lo), X.unit(lo, 'V', 3), 'end') : ''}${tx(50, Hh - 8, a + ' ' + un, 'start')}${tx(W - 8, Hh - 8, b + ' ' + un, 'end')}</svg><div class="mut">Average sensitivity ${X.unit((pts[60][1] - pts[0][1]) / (b - a), 'V/' + un, 3)}</div></div></div></div>`; } }
  return h;
}
// ---------- options bar + “check my equations” ----------
let freq = EC.store.get('elec.f', '50'), rms = EC.store.get('elec.rms', true), mtext = EC.store.get('elec.mn', '');
const mnames = () => mtext.split(/[,\s]+/).filter(Boolean).map(t => t.replace(/[^A-Za-z0-9_]/g, ''));
function optbar(){
  if (meth === 'thevenin' || meth === 'sourceTransform'){ const L = loads(), h = (N.term.a != null && N.term.b != null ? `<option value="">terminals a–b</option>` : '') + L.map(e => `<option value="${e.id}" ${e.id === curLoad ? 'selected' : ''}>${esc(e.lab)}</option>`).join(''), S = $('#eload'); if (S.innerHTML !== h) S.innerHTML = h; S.value = curLoad || ''; }
  $('#eopt').querySelectorAll('[data-for]').forEach(l => { const f = l.dataset.for; l.hidden = f === 'load' ? meth !== 'thevenin' && meth !== 'sourceTransform' : f === 'ac' || f === 'sim' ? meth !== f : f === 'mesh' ? meth !== 'mesh' : !['nodal', 'mesh', 'thevenin', 'superposition'].includes(meth); }); $('#eopt').hidden = ![...$('#eopt').querySelectorAll('[data-for]')].some(l => !l.hidden); }
let simT = EC.store.get('elec.T', ''), simZ = EC.store.get('elec.z', false); let simShow = [], simW = null;
$('#eload').addEventListener('change', e => { C.load = +e.target.value || null; EC.store.set('elec', C); render(); });
$('#esT').value = simT; $('#esz').checked = simZ; $('#esT').addEventListener('input', e => { simT = e.target.value; EC.store.set('elec.T', simT); schedule(); }); $('#esz').addEventListener('change', e => { simZ = e.target.checked; EC.store.set('elec.z', simZ); schedule(); });
$('#eout').addEventListener('change', e => { if (!e.target.dataset.ch) return; simShow = [...$('#eout').querySelectorAll('[data-ch]:checked')].map(q => q.dataset.ch); solve(); const d = $('#eout .echs'); if (d) d.open = true; });
// a cursor on the waveforms: the value of every curve at that instant
$('#eout').addEventListener('pointermove', e => { const g0 = e.target.closest && e.target.closest('.escope'), w = simW; if (!g0 || !w) return; const b = g0.getBoundingClientRect(), x = 360 * (e.clientX - b.left) / b.width, i = Math.max(0, Math.min(w.t.length - 1, Math.round((x - 50) / 302 * (w.t.length - 1)))), X0 = 50 + 302 * i / (w.t.length - 1), H0 = g0.viewBox.baseVal.height; g0.querySelector('.ecur').setAttribute('d', `M${X0} 8V${H0 - 20}`); w.L.forEach(c => { const q = $('#eout').querySelector(`.eleg [data-k="${c.key}"]`); if (q) q.innerHTML = X.unit(c.y[i], c.u); }); const h = $('#eout .etim'); if (h) h.innerHTML = 't = ' + X.unit(w.t[i], 's'); });
$('#efreq').value = freq; $('#erms').value = rms ? '1' : ''; $('#emn').value = mtext;
$('#efreq').addEventListener('input', e => { freq = e.target.value; EC.store.set('elec.f', freq); schedule(); });
$('#erms').addEventListener('change', e => { rms = !!e.target.value; EC.store.set('elec.rms', rms); schedule(); });
$('#emn').addEventListener('input', e => { mtext = e.target.value; EC.store.set('elec.mn', mtext); schedule(); });
const show = k => meth === 'mesh' ? (mnames()[+k.slice(1) - 1] || k) : k;
function linOf(src, res){ // “(v1-10)/2 + v1/5 = 3” → linear form in the unknowns
  const m = EC.prep(src).split('='); if (m.length !== 2 || !m[1].trim()) throw new Error('write one “=” in each equation');
  const vars = res.vars, sc = new Map([['p', 1e-12], ['n', 1e-9], ['u', 1e-6], ['m', 1e-3], ['k', 1e3], ['M', 1e6]]); N.el.forEach(e => { if (isFinite(e.val)) sc.set(e.lab, e.val); });
  const code = EC.R.parse(`(${m[0].replace(/µ/g, 'u')}) - (${m[1].replace(/µ/g, 'u')})`).compile(), names = new Map(vars.map(k => [k, show(k)]));
  const at = x => { const s = new Map(sc), full = Object.fromEntries(vars.map((k, i) => [k, x[i]])); vars.forEach((k, i) => { s.set(k, x[i]); s.set(k.toUpperCase(), x[i]); s.set(names.get(k), x[i]); });
    N.ctrls.forEach(q => { const d = res.defs[q.key]; if (d){ const v = d.c + Object.keys(d.t).reduce((t, k) => t + d.t[k] * (full[k] || 0), 0); s.set(q.name, v); s.set(q.name.replace(/[₀-₉ₓ]/g, 'x'), v); } });
    let y; try { y = code.evaluate(s); } catch (e){ throw new Error(/Undefined symbol (\S+)/.test(e.message) ? `“${RegExp.$1}” is not an unknown here. Use ${[...names.values()].join(', ')}` : e.message); } if (typeof y !== 'number' || !isFinite(y)) throw new Error('that is not a number'); return y; };
  const z = vars.map(() => 0), c = at(z), t = {}; vars.forEach((k, i) => { const e = [...z]; e[i] = 1; t[k] = at(e) - c; });
  const r = vars.map((_, i) => 2 + i * 1.7), want = c + vars.reduce((s, k, i) => s + t[k] * r[i], 0); if (Math.abs(at(r) - want) > 1e-6 * Math.max(1, Math.abs(want))) throw new Error('the equation must be linear in the unknowns');
  return {t, c};
}
function check(){
  const box = $('#echk'), res = last && last.res, can = (meth === 'nodal' || meth === 'mesh') && res && res.eqs && res.eqs.length && res.R; box.hidden = !can; if (!can) return;
  const ex = res.vars.map(show); $('#echkh').innerHTML = `Type your ${meth} equations, one per line, with the unknowns <b>${ex.map(esc).join(', ')}</b> as marked on the drawing. Any scale or arrangement is fine, and R1 or V1 stand for their values.`;
  $('#echkt').placeholder = meth === 'nodal' ? '(v1 - v2)/5 + v1/2 = 3.1' : '6*i1 + 3*(i1 - i2) = 42';
  const lines = $('#echkt').value.split('\n').map(s => s.trim()).filter(Boolean), sol = res.vars.map((k, i) => meth === 'mesh' ? (last.mesh || [])[i] : res.R.v[+Object.keys(res.nm).find(n => 'v' + res.nm[n] === k)]), hit = new Set();
  let h = lines.map((s, i) => { let c; try { c = X.checkEquation(res.eqs, res.vars, linOf(s, res), sol.every(isFinite) ? sol : null, show); } catch (e){ c = {ok: false, msg: e.message}; } if (c.ok && c.n) hit.add(c.n); return `<p class="nt"><b class="${c.ok ? 'okc' : 'err'}">${c.ok ? '✓' : '✗'} ${i + 1}</b> ${esc(c.msg)}</p>`; }).join('');
  if (lines.length && hit.size) h += `<p class="nt mut">${hit.size === res.eqs.length ? 'All the equations are there. You can solve the system now.' : `${hit.size} of ${res.eqs.length} equations found.`}</p>`;
  $('#echkr').innerHTML = h;
}
$('#echkt').addEventListener('input', check);
// ---------- netlist window ----------
$('#enet').addEventListener('click', () => {
  const o = document.createElement('div'); o.className = 'sovl sv'; o.innerHTML = `<div class="sovl-in netin" role="dialog" aria-modal="true" aria-label="Netlist"><h2>Type the circuit</h2><p class="mut">One part per line: name, node +, node −, value. Node 0 is the ground.</p><textarea class="inp" rows="8" spellcheck="false" aria-label="Netlist">V1 1 0 12\nR1 1 2 2k\nR2 2 0 4.7k\nI1 0 2 3m</textarea><p class="hint">R, V, I, C, L, D, S (switch: open / closed). Sources over time: <code>V1 1 0 sin 0 10 50</code> (offset, amplitude, frequency; also square, pulse, tri, step). More pins: <code>Q1 c b e npn 100</code>, <code>M1 d g s nmos 2 0.5m</code>, <code>U1 in+ in− out</code>, <code>T1 p+ p− s+ s− 10:1</code>, <code>P1 a b wiper 10k 50</code>. Dependent sources: E, G (voltage-controlled), H, F (current-controlled), for example <b>G1 0 2 R1 0.25</b>.</p><p class="err" role="alert"></p><div class="row"><button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>Draw it</button></div></div>`;
  document.body.appendChild(o); const ta = o.querySelector('textarea'), bye = () => { o.remove(); $('#enet').focus(); }; ta.focus(); ta.select();
  o.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') bye(); });
  o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-x]')) return bye(); if (!e.target.closest('[data-ok]')) return;
    try { C = X.fromNetlist(ta.value); } catch (err){ o.querySelector('.err').textContent = err.message; return; } reId(); sel = null; save(); bye(); render(); fit(); });
});
EC.share && EC.share.bar($('#esh'), () => [$('#eout')], () => 'Circuit solution: ' + METHODS.find(m => m[0] === meth)[1], () => { const q = svg.cloneNode(true), b = svg.getBoundingClientRect(); q.querySelectorAll('.hit,#eghost,.fxlayer,#etmp,rect[fill^=url]').forEach(n => n.remove()); q.removeAttribute('class'); q.setAttribute('width', b.width); return q.outerHTML.replace(/<path class="ew[^"]*"/g, '$& style="fill:none"').replace(/<g class="epart/g, '<g style="fill:none" class="epart'); });
{ const b = document.createElement('button'); b.className = 'btn sm phonly'; b.id = 'efull'; const set = on => { v.querySelector('.ewrap').classList.toggle('full', on); b.textContent = on ? 'Show the drawing' : 'Full screen'; b.setAttribute('aria-pressed', on); window.dispatchEvent(new Event('resize')); }; b.addEventListener('click', () => set(!v.querySelector('.ewrap').classList.contains('full'))); set(false); const h = $('#esh .shbar'); h && h.append(b); }
let lib = null; // a library item waiting to be placed: {name, props}
const PNAME = {D: 'diode', Q: 'transistor', M: 'MOSFET', POT: 'potentiometer', AM: 'ammeter', VM: 'voltmeter', FU: 'fuse', R: 'resistor', V: 'voltage source', I: 'current source', G: 'dependent source', C: 'capacitor', L: 'inductor', SW: 'switch', OA: 'op-amp', XF: 'transformer', GND: 'ground', T: 'terminal'};
function hint(){
  const h = $('#ehint'); let t = '';
  if (pend) t = 'Tap where the wire goes — a pin, a wire, or any grid point (the wire continues from there). Tap the last point again to stop.';
  else if (arm === 'W') t = 'Drag from point to point, or tap a start point then tap the end.';
  else if (arm) t = `Tap the grid to place a ${PNAME[arm]}${sticky ? ' (locked: tap the tool again to stop)' : ''}. Drop it on a wire to insert it there; pins snap to nearby wires.`;
  else if (!C.parts.length) t = 'Press a part above and drag it into space — or tap it, then tap the grid. Double-tap a tool to place several.';
  else if (openN) t = `${openN} open terminal${openN > 1 ? 's' : ''} (red) — drag from a pin to another pin, or tap a pin then tap where the wire goes.`;
  else if (!sel && C.parts.some(p => p.t === 'SW')) t = 'Tap a switch to open or close it.';
  h.textContent = t; h.hidden = !t;
}
// ---------- properties panel ----------
function props(){
  const el = $('#eprop'), p = sel && sel.k === 'p' ? part(sel.id) : null;
  if (!p || !(TW3(p.t) || p.t === 'T')){ el.innerHTML = ''; delete el.dataset.pid; return; }
  if (el.dataset.pid === String(p.id) && el.contains(document.activeElement)) return; // don't rebuild while typing
  el.dataset.pid = p.id;
  const inp = (k, val, ph, w = 100) => `<input class="inp" data-mk data-f="${k}" value="${esc(val == null ? '' : val)}" placeholder="${ph}" autocomplete="off" spellcheck="false" style="width:${w}px;min-height:38px;padding:4px 8px">`;
  let s = `<div class="row">`;
  if (p.sub) s += `<span class="esub">${esc(p.sub)}</span>`;
  if (TW3(p.t)) s += `<label class="field">Name ${inp('lab', p.lab, 'R1', 74)}</label>`;
  const sel_ = (f, opts, cur) => `<select class="inp" data-f="${f}" style="width:auto;min-height:38px;padding:4px 6px;font-size:13px">${opts.map(([v, n]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  if (p.model === 'ntc' || p.model === 'ptc' || p.model === 'rtd' || p.model === 'tc') s += `<label class="field">T (°C) ${inp('T', p.T == null ? 25 : p.T, '25', 64)}</label>`;
  if (p.model === 'ntc') s += `<label class="field">B (K) ${inp('B', p.B == null ? 3950 : p.B, '3950', 64)}</label>`;
  if (p.model === 'ldr') s += `<label class="field">Light (lx) ${inp('lux', p.lux == null ? 10 : p.lux, '10', 64)}</label><label class="field">γ ${inp('gamma', p.gamma == null ? 0.7 : p.gamma, '0.7', 50)}</label>`;
  if (p.model === 'tc') s += `<label class="field">S (V/°C) ${inp('S', p.S == null ? '41u' : p.S, '41u', 60)}</label>`;
  if (p.model) s += `<span class="esub">${X.modelNote(p)}</span>`;
  if (p.t === 'D'){
    s += `<label class="field">Kind ${sel_('dk', Object.entries(DK).map(([k, v]) => [k, v[0]]), p.dk || 'diode')}</label><label class="field">V<sub>F</sub> (V) ${inp('vf', p.vf == null ? 0.7 : p.vf, '0.7', 54)}</label>`;
    if (p.dk === 'zener' || p.dk === 'tvs') s += `<label class="field">V<sub>Z</sub> (V) ${inp('vz', p.vz, '5.1', 54)}</label>`;
  }
  if (p.t === 'Q') s += `<label class="field">Type ${sel_('pol', [['npn', 'NPN'], ['pnp', 'PNP']], p.pol || 'npn')}</label><label class="field">β ${inp('beta', p.beta == null ? 100 : p.beta, '100', 54)}</label><label class="field">V<sub>BE</sub> ${inp('vbe', p.vbe == null ? 0.7 : p.vbe, '0.7', 48)}</label><label class="field">V<sub>CE(sat)</sub> ${inp('vsat', p.vsat == null ? 0.2 : p.vsat, '0.2', 48)}</label>`;
  if (p.t === 'M') s += `<label class="field">Channel ${sel_('ch', [['n', 'N'], ['p', 'P']], p.ch || 'n')}</label><label class="field">V<sub>t</sub> (V) ${inp('vt', p.vt == null ? (p.ch === 'p' ? -2 : 2) : p.vt, '2', 50)}</label><label class="field" title="i_D = K(v_GS − V_t)² in saturation, with K = ½·k′·(W/L)">K = ½k′W/L (A/V²) ${inp('K', p.K == null ? '0.5m' : p.K, '0.5m', 60)}</label>`;
  if (p.t === 'POT') s += `<label class="field">Wiper ${p.pos == null ? 50 : p.pos}% <input type="range" data-f="pos" min="0" max="100" step="1" value="${p.pos == null ? 50 : p.pos}" style="width:120px"></label>`;
  if (p.t === 'FU') s += `<label class="field">Rating (A) ${inp('rating', p.rating, '1', 54)}</label>`;
  if (p.t === 'POT'){ const ta = p.turn || 270; s += `<label class="field">Angle (°) ${inp('ang', X.num((p.pos == null ? 50 : p.pos) * ta / 100, 4), '135', 64)}</label><label class="field" title="270° for a single-turn pot, 3600° for a ten-turn pot">of total ${inp('turn', ta, '270', 60)}</label>`; }
  if (p.t === 'AM' || p.t === 'VM') s += `<label class="field" title="Empty = ideal meter">Internal R (Ω) ${inp('rin', p.rin, p.t === 'AM' ? '0 (ideal)' : '∞ (ideal)', 92)}</label>`;
  if (p.t === 'OA') s += `<label class="field">+ supply (V) ${inp('vp', p.vp, 'none', 60)}</label><label class="field">− supply (V) ${inp('vn', p.vn, 'none', 60)}</label><label class="field" title="Gain–bandwidth product: used in the AC and Time simulation tabs">GBW (Hz) ${inp('gbw', p.gbw, 'ideal', 64)}</label><label class="field" title="The fastest the output can move: used in the Time simulation tab">Slew rate (V/µs) ${inp('sr', p.sr, 'ideal', 64)}</label><label class="field" title="Input offset voltage">V<sub>OS</sub> (V) ${inp('vos', p.vos, '0', 58)}</label>`;
  const nlin = C.parts.some(q => X.NL[q.t]), vi = (p.t === 'V' || p.t === 'I') && !p.model, wf = p.wf || 'dc';
  if (vi && meth === 'ac' && (nlin || wf === 'sin')) s += `<label class="field" title="Peak value of the sine on top of the DC value">Signal amplitude (${UNIT[p.t]}) ${inp('amp', p.amp, nlin ? '0' : '10', 74)}</label>`;
  if (vi && meth === 'ac') s += `<label class="field">Phase (°) ${inp('ph', p.ph, '0', 60)}</label>`;
  if (vi && meth === 'sim'){ s += `<label class="field">Waveform ${sel_('wf', Object.entries(X.WF), wf)}</label>`; if (wf !== 'dc') s += `<label class="field">Amplitude (${UNIT[p.t]}) ${inp('amp', p.amp, '10', 64)}</label>`; if (wf !== 'dc' && wf !== 'step') s += `<label class="field">f (Hz) ${inp('fq', p.fq, '50', 60)}</label><label class="field">Phase (°) ${inp('ph', p.ph, '0', 50)}</label>`; if (wf === 'square' || wf === 'pulse') s += `<label class="field">Duty (%) ${inp('duty', p.duty, '50', 48)}</label>`; if (wf !== 'dc') s += `<label class="field">Starts at (s) ${inp('td', p.td, '0', 56)}</label>`; }
  if ((p.t === 'Q' || p.t === 'M') && (meth === 'ac' || meth === 'sim')) s += `<label class="field" title="Early voltage (BJT) or 1/λ (MOSFET). Empty = r_o is infinite">V<sub>A</sub> (V) ${inp('va', p.va, '∞', 52)}</label>`;
  if (p.t === 'XF'){ s += `<label class="field">Turns N<sub>1</sub>:N<sub>2</sub> ${inp('n', p.n == null ? '10:1' : p.n, '10:1', 74)}</label><label class="field">Model ${sel_('xk', [['ideal', 'ideal'], ['real', 'coupled coils']], p.xk || 'ideal')}</label>`; if (p.xk === 'real') s += `<label class="field">L<sub>1</sub> (H) ${inp('L1', p.L1, '1', 60)}</label><label class="field">Coupling k ${inp('k', p.k == null ? 0.99 : p.k, '0.99', 54)}</label>`; s += `<label class="field" style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" data-f="rev" ${p.rev ? 'checked' : ''}> dots opposite</label><button class="btn sm" data-a="flip" title="Swap the two sides">Mirror ⇋</button>`; }
  if (p.t === 'D' && !['zener', 'tvs'].includes(p.dk)){ s += `<label class="field" style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" data-f="exp" ${p.exp ? 'checked' : ''}> exponential</label>`; if (p.exp) s += `<label class="field">I<sub>S</sub> (A) ${inp('Is', p.Is == null ? '1e-14' : p.Is, '1e-14', 70)}</label><label class="field">n ${inp('nn', p.nn == null ? 1 : p.nn, '1', 44)}</label><label class="field">T (°C) ${inp('Td', p.Td == null ? 25 : p.Td, '25', 50)}</label>`; }
  if (p.t === 'M') s += `<label class="field" title="k′ = μₙCₒₓ. When it is given, K = ½·k′·(W/L)">or k′ (A/V²) ${inp('kp', p.kp, '100u', 60)}</label><label class="field">W/L ${inp('wl', p.wl, '10', 48)}</label>`;
  if (p.t === 'Q' || p.t === 'M' || p.t === 'POT') s += `<button class="btn sm" data-a="flip" title="Mirror left–right">Mirror ⇋</button>`;
  if (UNIT[p.t] && !(p.t === 'V' && p.model)) s += `<label class="field">${p.model === 'rtd' ? 'R<sub>0</sub> at 0 °C' : p.model === 'ldr' ? 'R at 10 lx' : p.model ? 'R<sub>25</sub>' : 'Value'} ${vi && wf !== 'dc' && meth === 'sim' ? ', DC part' : ''} (${UNIT[p.t]}) ${inp('val', p.val, {R: '4.7k', C: '10u', L: '5m', POT: '10k'}[p.t] || '10')}</label>`;
  if (p.t === 'C' || p.t === 'L') s += `<label class="field" title="Optional: the initial value at t = 0 if the problem gives it (Transient tab)">${p.t === 'C' ? 'v(0) V' : 'i(0) A'} ${inp('ic', p.ic, 'auto', 70)}</label>`;
  if (p.t === 'SW'){
    s += `<label class="field">State <select class="inp" data-f="closed" style="width:auto;min-height:38px;padding:4px 6px"><option value="1" ${p.closed ? 'selected' : ''}>Closed</option><option value="" ${p.closed ? '' : 'selected'}>Open</option></select></label>`;
    s += `<label class="field" style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" data-f="tog" ${p.tog ? 'checked' : ''}> changes at t = 0</label><label class="field" title="Optional: the switch changes again at this time">and at t = ${inp('t2', p.t2, 'never', 64)} s</label>`;
    if (meth === 'sim') s += `<label class="field" title="Switch on and off repeatedly, as in a converter">or repeats at (Hz) ${inp('fq', p.fq, 'no', 64)}</label>${X.parseVal(p.fq) > 0 ? `<label class="field">Duty (%) ${inp('duty', p.duty, '50', 48)}</label>` : ''}`;
  }
  if (p.t === 'OA') s += `<button class="btn sm" data-a="flip" title="Swap the + and − inputs">Swap + / −</button>`;
  if (X.DEP[p.t]){
    const rs = C.parts.filter(q => q.t === 'R' || (X.VCTL[p.t] && q !== p && (['V', 'I', 'C', 'L', 'VM', 'SW'].includes(q.t) || X.DEP[q.t])));
    s += `<label class="field">Type <select class="inp" data-f="t" style="width:auto;min-height:38px;padding:4px 6px;font-size:13px;direction:ltr">${Object.entries(DEPT).map(([k, n]) => `<option value="${k}" ${p.t === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
    s += `<label class="field">k ${inp('k', p.k, '0.25', 70)}</label>`;
    s += `<label class="field">${X.VCTL[p.t] ? 'v<sub>x</sub> across' : 'i<sub>x</sub> through'} <select class="inp" data-f="ctl" style="width:auto;min-height:38px;padding:4px 6px;direction:ltr"><option value="">—</option>${rs.map(q => `<option ${q.lab === p.ctl ? 'selected' : ''}>${esc(q.lab)}</option>`).join('')}</select></label>`;
    if (X.VCTL[p.t]) s += '<span class="hint">For any two nodes: place a voltmeter between them and choose it here.</span>';
  }
  if (p.t === 'T') s += `<label class="field">Terminal <select class="inp" data-f="lab" style="width:auto;min-height:38px"><option ${p.lab === 'a' ? 'selected' : ''}>a</option><option ${p.lab === 'b' ? 'selected' : ''}>b</option></select></label>`;
  s += `<span style="flex:1"></span>${TW3(p.t) ? '<button class="btn sm" data-a="rot">Rotate ⟳</button>' : ''}<button class="btn sm" data-a="del">Delete</button></div>`;
  el.innerHTML = s;
}
$('#eprop').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'del') del(); if (b.dataset.a === 'rot') rotate(); if (b.dataset.a === 'flip') flip(); });
const onField = e => {
  const f = e.target.dataset.f, p = sel && sel.k === 'p' ? part(sel.id) : null; if (!f || !p) return;
  let val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (f === 'closed') val = !!val;
  if (f === 'ang'){ const a = X.parseVal(val), tt = X.parseVal(p.turn) || 270; if (!isFinite(a)) return; p.pos = String(+Math.min(100, Math.max(0, 100 * a / tt)).toFixed(3)); save(true); gp.innerHTML = ''; render(); e.target.focus(); return; }
  if (f === 'dk'){ const k = DK[val] || DK.diode; p.vf = String(k[1]); if (k[2]) p.vz = p.vz || String(k[2]); else delete p.vz; delete p.sub; }
  if (f === 'wf' && val !== 'dc'){ if (!p.amp){ p.amp = val === 'sin' && X.parseVal(p.val) ? String(p.val) : '1'; if (val === 'sin') p.val = '0'; } if (!p.fq) p.fq = '50'; }
  if (f === 'xk' && val === 'real' && !p.L1) p.L1 = '1';
  if (f === 'ch'){ p.vt = val === 'p' ? '-2' : '2'; }
  if (f === 'lab' && TW3(p.t)){
    val = val.replace(/[^A-Za-z0-9_]/g, '').slice(0, 6); if (!val) return;
    if (C.parts.some(q => q !== p && q.lab === val)) return;
    C.parts.forEach(q => { if (q.ctl === p.lab) q.ctl = val; });
  }
  if (e.type === 'input' && e.target.tagName === 'SELECT') return;
  if (e.target.type === 'range'){ p[f] = val; save(true); const lab = e.target.parentElement.firstChild; if (lab) lab.textContent = `Wiper ${val}% `; gp.innerHTML = ''; render(); return; }
  p[f] = val;
  save(e.type === 'input'); if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') { delete $('#eprop').dataset.pid; render(); } else { const keep = document.activeElement; gp.innerHTML = ''; render(); keep && keep.focus && keep.focus(); }
};
$('#eprop').addEventListener('input', onField); $('#eprop').addEventListener('change', onField);
$('#eprop').addEventListener('focusin', e => { if (e.target.dataset.f) snap(); });
// ---------- interaction ----------
const world = e => { const r = svg.getBoundingClientRect(); return {x: cam.x + (e.clientX - r.left) / cam.z, y: cam.y + (e.clientY - r.top) / cam.z}; };
function view(){ const r = svg.getBoundingClientRect(); if (r.width) svg.setAttribute('viewBox', `${cam.x} ${cam.y} ${r.width / cam.z} ${r.height / cam.z}`); placeFab(); }
function fit(){
  const r = svg.getBoundingClientRect(); if (!r.width) return;
  const P = []; C.parts.forEach(p => X.pinsOf(p).concat([{x: p.x, y: p.y}]).forEach(q => P.push(q))); C.wires.forEach(w => { P.push(w.a, w.b); });
  if (!P.length){ cam = {x: -60, y: -60, z: 1}; view(); return; }
  const x0 = Math.min(...P.map(p => p.x)) - 80, x1 = Math.max(...P.map(p => p.x)) + 110, y0 = Math.min(...P.map(p => p.y)) - 70, y1 = Math.max(...P.map(p => p.y)) + 60;
  cam.z = Math.max(Math.min(r.width / (x1 - x0), r.height / (y1 - y0), 1.7), .35);
  cam.x = (x0 + x1) / 2 - r.width / cam.z / 2; cam.y = (y0 + y1) / 2 - r.height / cam.z / 2; view();
}
function connAt(pt){ // nearest connection point (pin / wire end / corner)
  const lim = 22 / Math.min(cam.z, 1.3); let best = null;
  const consider = q => { const d = Math.hypot(q.x - pt.x, q.y - pt.y); if (d < lim && (!best || d < best.d)) best = {d, x: q.x, y: q.y}; };
  C.parts.forEach(p => X.pinsOf(p).forEach(consider));
  C.wires.forEach(w => { consider(w.a); consider(w.b); });
  return best;
}
function nextLab(t, pre0){
  if (pre0){ const used = new Set(C.parts.map(p => p.lab)); for (let i = 1; ; i++) if (!used.has(pre0 + i)) return pre0 + i; }
  const pre = {R: 'R', V: 'V', I: 'I', E: 'E', H: 'H', G: 'G', F: 'F', C: 'C', L: 'L', SW: 'S', OA: 'OA', D: 'D', Q: 'Q', M: 'M', POT: 'P', AM: 'A', VM: 'VM', FU: 'FU', XF: 'T'}[t], used = new Set(C.parts.map(p => p.lab));
  if (t === 'T') return C.parts.some(p => p.t === 'T' && p.lab === 'a') ? 'b' : 'a';
  for (let i = 1; ; i++) if (!used.has(pre + i)) return pre + i;
}
const ptrs = new Map(); let drag = null, pinch = null, lastTap = {id: 0, t: 0}, ghost = null, pend = null, sticky = false, hover = null;
const gg = $('#eghost'), fab = $('#efab');
// every point a new pin can join: pins and wire ends
const connPts = () => { const r = []; C.parts.forEach(p => X.pinsOf(p).forEach(q => r.push(q))); C.wires.forEach(w => { r.push(w.a, w.b); }); return r; };
// the straight wire segment under a point (to drop a part onto a wire)
function segAt(pt){
  const lim = 12 / Math.min(cam.z, 1.3); let best = null;
  C.wires.forEach(w => X.wireSegs(w).forEach(([a, b]) => {
    const h = a.y === b.y, d = h ? Math.abs(pt.y - a.y) : Math.abs(pt.x - a.x), lo = h ? Math.min(a.x, b.x) : Math.min(a.y, b.y), hi = h ? Math.max(a.x, b.x) : Math.max(a.y, b.y), t = h ? pt.x : pt.y;
    if (d < lim && t > lo - 4 && t < hi + 4 && (!best || d < best.d)) best = {d, w, a, b, h};
  }));
  return best;
}
function ghostAt(pt){
  const t = arm, two = TWO[t];
  let rot = t === 'R' || t === 'SW' ? 3 : 0, x = g(pt.x), y = g(pt.y), onw = null;
  const sg = two && segAt(pt);
  if (sg){ // align with the wire and sit on it, so the wire is split around the part
    rot = sg.h ? (t === 'R' || t === 'SW' ? 3 : 1) : 0;
    if (sg.h){ y = sg.a.y; } else { x = sg.a.x; }
    const pins = X.pinsOf({t, x, y, rot});
    const lo = sg.h ? Math.min(sg.a.x, sg.b.x) : Math.min(sg.a.y, sg.b.y), hi = sg.h ? Math.max(sg.a.x, sg.b.x) : Math.max(sg.a.y, sg.b.y);
    if (pins.every(q => { const v = sg.h ? q.x : q.y; return v >= lo && v <= hi; })) onw = sg;
  }
  if (!onw){ // magnet: shift by up to one grid step so that pins land on open connection points
    const tg = connPts(); let best = {n: 0, dx: 0, dy: 0};
    for (const dx of [0, -S, S]) for (const dy of [0, -S, S]){
      const n = X.pinsOf({t, x: x + dx, y: y + dy, rot}).filter(q => tg.some(c => c.x === q.x && c.y === q.y)).length;
      if (n > best.n || (n === best.n && n && Math.abs(dx) + Math.abs(dy) < Math.abs(best.dx) + Math.abs(best.dy))) best = {n, dx, dy};
    }
    x += best.dx; y += best.dy;
  }
  return {t, x, y, rot, onw};
}
function drawGhost(){
  if (!ghost){ gg.innerHTML = ''; return; }
  const p = Object.assign({lab: nextLab(ghost.t), val: DEFV[ghost.t] || '', k: '0.5', tog: ghost.t === 'SW'}, lib && lib.props, ghost);
  gg.innerHTML = (TW3(p.t) ? `<g transform="translate(${p.x} ${p.y}) rotate(${p.rot * 90})">${body(p)}</g>` : '') + upright(p) + X.pinsOf(p).map(q => `<circle class="epin" cx="${q.x}" cy="${q.y}" r="4"/>`).join('');
}
function place(gh){
  snap();
  const p = {id: nid++, t: gh.t, x: gh.x, y: gh.y, rot: gh.rot, lab: nextLab(gh.t), val: DEFV[gh.t] || ''};
  if (gh.t === 'SW'){ p.closed = false; p.tog = true; }
  if (gh.t === 'D'){ p.dk = 'diode'; p.vf = '0.7'; }
  if (gh.t === 'Q'){ p.pol = 'npn'; p.beta = '100'; }
  if (gh.t === 'M'){ p.ch = 'n'; p.vt = '2'; p.K = '0.5m'; }
  if (gh.t === 'POT') p.pos = 50;
  if (gh.t === 'XF') p.n = '10:1';
  if (lib){ Object.assign(p, lib.props); p.sub = lib.name; if (lib.props.lab0) { p.lab = nextLab(gh.t, lib.props.lab0); delete p.lab0; } lib = null; }
  if (X.DEP[gh.t]){ p.k = '0.5'; const r = C.parts.find(q => q.t === 'R'); p.ctl = r ? r.lab : ''; }
  if (gh.onw){ // split the wire around the new part
    const w = gh.onw.w, segs = X.wireSegs(w), pins = X.pinsOf(p);
    C.wires = C.wires.filter(q => q !== w);
    const add = (a, b) => { if (a.x !== b.x || a.y !== b.y) C.wires.push({id: nid++, a: {x: a.x, y: a.y}, b: {x: b.x, y: b.y}, vf: a.x === b.x}); };
    segs.forEach(([a, b]) => {
      if (a === gh.onw.a && b === gh.onw.b || (a.x === gh.onw.a.x && a.y === gh.onw.a.y && b.x === gh.onw.b.x && b.y === gh.onw.b.y)){
        const d = q => Math.hypot(q.x - a.x, q.y - a.y), [n1, n2] = d(pins[0]) < d(pins[1]) ? pins : [pins[1], pins[0]];
        add(a, n1); add(n2, b);
      } else add(a, b);
    });
  }
  C.parts.push(p); sel = {k: 'p', id: p.id};
  if (!sticky) setArm(null);
  save(); flash(p.id, true);
}
// light up a part: on placing it (with a chime), and silently when it is selected or tapped again
function flash(id, sound){ EC.fx.ignite(null, {key: 'e' + id, sound}); render(); const el = gp.querySelector(`[data-p="${id}"]`); if (el) EC.fx.burst(el); }
const tapEnd = (pt) => { const c = connAt(pt); return c ? {x: c.x, y: c.y, conn: true} : (() => { const sg = segAt(pt); return sg ? (sg.h ? {x: g(pt.x), y: sg.a.y, conn: true} : {x: sg.a.x, y: g(pt.y), conn: true}) : {x: g(pt.x), y: g(pt.y), conn: false}; })(); };
function rubber(pt){
  if (!pend){ tmp.setAttribute('d', ''); return; }
  const b = tapEnd(pt), vf = Math.abs(b.y - pend.y) > Math.abs(b.x - pend.x);
  tmp.setAttribute('d', wpath({a: pend, b, vf}) || '');
}
function finishPend(pt){
  const b = tapEnd(pt);
  if (b.x === pend.x && b.y === pend.y){ pend = null; tmp.setAttribute('d', ''); render(); return; }
  snap(); C.wires.push({id: nid++, a: {x: pend.x, y: pend.y}, b: {x: b.x, y: b.y}, vf: Math.abs(b.y - pend.y) > Math.abs(b.x - pend.x)});
  pend = b.conn ? null : {x: b.x, y: b.y}; // an empty grid point keeps the wire going (polyline)
  tmp.setAttribute('d', ''); sel = null; save(); render();
}
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (ptrs.size === 2){ const [a, b] = [...ptrs.values()]; pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cx: cam.x, cy: cam.y}; drag = null; tmp.setAttribute('d', ''); return; }
  const pt = world(e);
  if (arm && arm !== 'W'){ ghost = ghostAt(pt); drawGhost(); drag = {k: 'place', sx: e.clientX, sy: e.clientY}; return; }
  if (pend){ drag = {k: 'tapwire'}; rubber(pt); return; }
  if (arm === 'W'){ const s0 = tapEnd(pt); drag = {k: 'wire', a: {x: s0.x, y: s0.y}, sx: e.clientX, sy: e.clientY, vf: null, pin: true}; return; }
  const c = connAt(pt), gpart = e.target.closest('[data-p]'), wire = e.target.closest('[data-w]');
  if (c){ drag = {k: 'wire', a: {x: c.x, y: c.y}, sx: e.clientX, sy: e.clientY, vf: null, pin: true}; return; }
  if (gpart){
    const p = part(+gpart.dataset.p); sel = {k: 'p', id: p.id};
    if ((meth === 'thevenin' || meth === 'sourceTransform') && p.t === 'R') C.load = p.id;
    if (meth === 'superposition' && TWO[p.t]) C.target = p.id;
    const now = Date.now(); if (lastTap.id === p.id && now - lastTap.t < 350 && TW3(p.t) && p.t !== 'SW'){ rotate(); lastTap = {id: 0, t: 0}; return; } lastTap = {id: p.id, t: now};
    const pins = X.pinsOf(p), att = [];
    C.wires.forEach(w => ['a', 'b'].forEach(k => { if (pins.some(q => q.x === w[k].x && q.y === w[k].y)) att.push({w, k, x: w[k].x, y: w[k].y}); }));
    drag = {k: 'move', p, ox: pt.x - p.x, oy: pt.y - p.y, px: p.x, py: p.y, sx: e.clientX, sy: e.clientY, moved: false, att};
    flash(p.id, false); return;
  }
  if (wire){ const sg = segAt(pt), a = sg ? (sg.h ? {x: g(pt.x), y: sg.a.y} : {x: sg.a.x, y: g(pt.y)}) : {x: g(pt.x), y: g(pt.y)};
    drag = {k: 'wire', a, sx: e.clientX, sy: e.clientY, vf: null, wid: +wire.dataset.w}; return; }
  if (sel){ sel = null; render(); }
  drag = {k: 'pan', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y};
});
svg.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)){ // hover (mouse / pen): preview what a tap would do
    const pt = world(e); hover = pt;
    if (arm && arm !== 'W'){ ghost = ghostAt(pt); drawGhost(); }
    else if (pend) rubber(pt);
    else { const c = connAt(pt); svg.style.cursor = c ? 'crosshair' : e.target.closest('[data-p]') ? 'move' : ''; }
    return;
  }
  ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pinch && ptrs.size === 2){
    const [a, b] = [...ptrs.values()], r = svg.getBoundingClientRect(), z = Math.min(Math.max(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, .3), 4);
    const wx = pinch.cx + (pinch.mx - r.left) / pinch.z, wy = pinch.cy + (pinch.my - r.top) / pinch.z;
    cam.z = z; cam.x = wx - (pinch.mx - r.left) / z; cam.y = wy - (pinch.my - r.top) / z; view(); return;
  }
  if (!drag) return;
  const pt = world(e);
  if (drag.k === 'pan'){ cam.x = drag.cx - (e.clientX - drag.sx) / cam.z; cam.y = drag.cy - (e.clientY - drag.sy) / cam.z; view(); }
  else if (drag.k === 'place'){ ghost = ghostAt(pt); drawGhost(); }
  else if (drag.k === 'tapwire') rubber(pt);
  else if (drag.k === 'move'){
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6){ drag.moved = true; snap(); }
    if (drag.moved){
      const nx = g(pt.x - drag.ox), ny = g(pt.y - drag.oy);
      if (nx !== drag.p.x || ny !== drag.p.y){ drag.p.x = nx; drag.p.y = ny; const dx = nx - drag.px, dy = ny - drag.py; drag.att.forEach(a => { a.w[a.k] = {x: a.x + dx, y: a.y + dy}; }); render(); }
    }
  } else if (drag.k === 'wire'){
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (drag.vf == null && Math.hypot(dx, dy) > 8) drag.vf = Math.abs(dy) > Math.abs(dx);
    const b = tapEnd(pt);
    tmp.setAttribute('d', wpath({a: drag.a, b, vf: drag.vf}) || '');
  }
});
const up = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
  if (!drag) return;
  const pt = world(e), d = drag; drag = null;
  if (d.k === 'move' && d.moved){ save(); render(); }
  if (d.k === 'move' && !d.moved && d.p.t === 'SW' && e.type === 'pointerup') flick(d.p);
  if (d.k === 'place'){ const gh = ghostAt(pt); ghost = null; drawGhost(); place(gh); }
  if (d.k === 'tapwire' && pend) finishPend(pt);
  if (d.k === 'wire'){
    tmp.setAttribute('d', '');
    const b = tapEnd(pt);
    if (d.wid && d.vf == null){ sel = {k: 'w', id: d.wid}; render(); }
    else if (d.vf == null && d.pin){ pend = {x: d.a.x, y: d.a.y}; sel = null; render(); } // tap on a pin: wire follows the next tap
    else if (b.x !== d.a.x || b.y !== d.a.y){ snap(); C.wires.push({id: nid++, a: d.a, b: {x: b.x, y: b.y}, vf: !!d.vf}); sel = null; save(); render(); }
  }
};
svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
svg.addEventListener('pointerleave', () => { if (!drag && ghost){ ghost = null; drawGhost(); } });
svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(), pt = world(e); cam.z = Math.min(Math.max(cam.z * Math.exp(-e.deltaY * .0015), .3), 4); cam.x = pt.x - (e.clientX - r.left) / cam.z; cam.y = pt.y - (e.clientY - r.top) / cam.z; view(); }, {passive: false});
function setArm(t, st = false, keep = false){
  if (!keep) lib = null;
  arm = t; sticky = !!(t && st); if (!t || t !== 'W') { pend = null; tmp.setAttribute('d', ''); }
  ghost = null; drawGhost();
  v.querySelectorAll('.pal').forEach(b => { b.setAttribute('aria-pressed', b.dataset.t === t); b.classList.toggle('lock', b.dataset.t === t && sticky); });
  svg.style.cursor = t ? 'crosshair' : ''; hint();
}
// palette: press a part and drag it straight onto the grid; tap = place one, double-tap = keep placing (locked)
let palTap = {t: null, at: 0};
const bar = v.querySelector('.ctool');
EC.fx.palette(bar, {target: svg, skip: t => t === 'W',
  move(t, e, ins){ if (!ins){ if (ghost){ ghost = null; drawGhost(); } return; } if (arm !== t || sticky) setArm(t); ghost = ghostAt(world(e)); drawGhost(); },
  drop(t, e){ if (arm !== t) setArm(t); const gh = ghostAt(world(e)); ghost = null; drawGhost(); place(gh); },
  cancel(){ setArm(null); }});
bar.addEventListener('click', e => {
  const b = e.target.closest('.pal'); if (!b || !EC.fx.clickOk(bar)) return;
  const t = b.dataset.t, now = Date.now();
  if (palTap.t === t && now - palTap.at < 400){ setArm(t, true); palTap = {t: null, at: 0}; return; }
  palTap = {t, at: now};
  setArm(arm === t ? null : t);
});
// floating actions next to the selected part / wire
function placeFab(){
  const p = sel && sel.k === 'p' ? part(sel.id) : null, w = sel && sel.k === 'w' ? C.wires.find(q => q.id === sel.id) : null;
  if (!p && !w){ fab.hidden = true; return; }
  const r = svg.getBoundingClientRect(), q = p ? {x: p.x, y: p.y} : {x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2};
  const sx = (q.x - cam.x) * cam.z, sy = (q.y - cam.y) * cam.z;
  fab.hidden = false;
  fab.innerHTML = (p && p.t === 'SW' ? `<button class="btn sm" data-a="sw">${shut(p) ? 'Open' : 'Close'}</button>` : '') + (p && TW3(p.t) ? '<button class="btn sm" data-a="rot" title="Rotate (R)" aria-label="Rotate">⟳</button>' : '') + '<button class="btn sm" data-a="del" title="Delete" aria-label="Delete">✕</button>';
  fab.style.left = Math.min(Math.max(sx + 30, 4), r.width - 90) + 'px'; fab.style.top = Math.min(Math.max(sy - 62, 4), r.height - 44) + 'px';
}
fab.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'sw') flick(part(sel.id)); if (b.dataset.a === 'del') del(); if (b.dataset.a === 'rot') rotate(); });
// open or close a switch: the lever turns, and the charges follow
function flick(p){
  const c = FL.toggle(p); if (meth !== 'transient' && meth !== 'sim'){ delete $('#eprop').dataset.pid; save(); } render();
  const b = gp.querySelector(`[data-p="${p.id}"] .blade`); if (b && b.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches){ const T = a => `rotate(${a}deg)`; b.removeAttribute('transform'); b.style.transformOrigin = '0px 16px'; b.style.transform = T(c ? 0 : -47); b.animate([{transform: T(c ? -47 : 0)}, {transform: T(c ? 0 : -47)}], {duration: 220, easing: 'ease-in'}); }
  EC.fx.ignite(null, {key: 'e' + p.id, sound: true});
}
function rotate(){
  const p = sel && sel.k === 'p' ? part(sel.id) : null; if (!p || !TW3(p.t)) return;
  snap();
  const before = X.pinsOf(p); p.rot = ((p.rot || 0) + 1) % 4; const after = X.pinsOf(p);
  movePins(before, after);
}
function flip(){ // op-amp: swap the + and − inputs (the wires stay); transistor / pot: mirror, the wires follow the pins
  const p = sel && sel.k === 'p' ? part(sel.id) : null; if (!p || !(p.t === 'OA' || X.THREE[p.t])) return;
  snap();
  if (p.t === 'OA'){ p.flip = !p.flip; delete $('#eprop').dataset.pid; save(); render(); return; }
  const before = X.pinsOf(p); p.flip = !p.flip; movePins(before, X.pinsOf(p));
}
function movePins(before, after){
  // wires follow their pin (they are L-shaped, so any new pin position still works)
  const moves = [];
  C.wires.forEach(w => ['a', 'b'].forEach(k => { const i = before.findIndex(q => q.x === w[k].x && q.y === w[k].y); if (i >= 0) moves.push([w, k, i]); }));
  moves.forEach(([w, k, i]) => { w[k] = {x: after[i].x, y: after[i].y}; });
  delete $('#eprop').dataset.pid; save(); render();
}
function del(){
  if (!sel) return; snap();
  if (sel.k === 'p'){ C.parts = C.parts.filter(p => p.id !== sel.id); if (C.load === sel.id) C.load = null; if (C.target === sel.id) C.target = null; }
  else C.wires = C.wires.filter(w => w.id !== sel.id);
  sel = null; save(); render(); EC.toast('Deleted', 'Undo', () => H.undo(), 3500);
}
$('#eundo').addEventListener('click', () => H.undo());
$('#eredo').addEventListener('click', () => H.redo());
$('#efit').addEventListener('click', fit);
$('#eclr').addEventListener('click', () => { if (!C.parts.length && !C.wires.length) return; C = {parts: [], wires: []}; sel = null; save(); render(); EC.toast('Drawing cleared', 'Undo', () => H.undo()); });
$('#epre').addEventListener('change', e => { if (!e.target.value) return; const had = C.parts.length; C = preset(e.target.value); simShow = []; simT = ''; $('#esT').value = ''; EC.store.set('elec.T', ''); reId(); sel = null; save(); setMeth(meth); fit(); e.target.value = ''; if (had) EC.toast('Example loaded', 'Undo', () => H.undo()); });
document.addEventListener('keydown', e => {
  if (!v.classList.contains('act') || e.target.matches('input,textarea,select')) return;
  if (e.key === 'Delete' || e.key === 'Backspace') del();
  else if (e.key === 'r' || e.key === 'R') rotate();
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')){ e.preventDefault(); e.shiftKey ? H.redo() : H.undo(); }
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')){ e.preventDefault(); H.redo(); }
  else if (e.key === 'Escape'){ pend = null; tmp.setAttribute('d', ''); setArm(null); sel = null; render(); }
});
function setMeth(m){
  meth = m; EC.store.set('elec.m', m); delete $('#eprop').dataset.pid;
  $('#etabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.m === m)); $('#emsel').value = m;
  render();
}
$('#etabs').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) setMeth(b.dataset.m); });
$('#emsel').addEventListener('change', e => setMeth(e.target.value)); $('#emsel').value = meth;
EC.fx.allParts && EC.fx.allParts(v);
$('#esym').checked = sym;
$('#esym').addEventListener('change', e => { sym = e.target.checked; EC.store.set('elec.sym', sym); schedule(); });
FL = EC.elecAnim({svg, box: v.querySelector('.ecv'), layer: $('#eflow'), over: $('#eglow'), active: () => v.classList.contains('act'), get: () => C, mode: () => ({m: meth === 'transient' || meth === 'sim' ? meth : '', waves: meth === 'sim', ac: meth === 'ac', f: X.parseVal(freq) > 0 ? X.parseVal(freq) : 50, rms})});
let rh = 0; const ro = new ResizeObserver(() => { const h = svg.getBoundingClientRect().height, big = rh && h && Math.abs(h - rh) > 90; if (h) rh = h; if (big && innerWidth < 900) fit(); else view(); }); ro.observe(svg);

// ---------- presets (circuits from the lectures + the lab) ----------
const NETS = {
  xfmr: ['ac', 'V1 1 0 230\nT1 1 0 2 3 230:12\nR1 2 3 8'],
  supply: ['sim', 'V1 1 0 sin 0 325 50\nT1 1 0 2 3 20:1\nD1 2 4\nD2 3 4\nD3 0 2\nD4 0 3\nC1 4 0 1000u\nRL 4 0 100'],
  ceamp: ['ac', 'VCC 1 0 12\nR1 1 2 47k\nR2 2 0 10k\nRC 1 3 4.7k\nRE 4 0 1k\nQ1 3 2 4 npn 150\nVin 5 0 sin 0 10m 1k\nC1 5 2 10u\nC2 4 0 100u\nC3 3 6 10u\nRL 6 0 10k'],
  schmitt: ['sim', 'R1 3 2 10k\nC1 2 0 100n\nR2 3 4 10k\nR3 4 0 10k\nU1 4 2 3 12 -12'],
  buck: ['sim', 'V1 1 0 12\nS1 1 2 open\nD1 0 2\nL1 2 3 100u\nC1 3 0 100u\nRL 3 0 5', q => { Object.assign(q('S1'), {fq: '50k', duty: '50', tog: false}); q('D1').vf = '0.4'; q('D1').dk = 'schottky'; }],
  slew: ['sim', 'V1 1 0 sin 0 5 50k\nR1 1 2 1k\nR2 2 3 1k\nU1 0 2 3 15 -15\nRL 3 0 2k', q => Object.assign(q('U1'), {gbw: '1M', sr: '0.5'})]
};
function preset(k, pure){
  let id = 1; const P = [], W = [];
  const p = (t, x, y, rot, val, lab, extra = {}) => { P.push(Object.assign({id: id++, t, x, y, rot, val: String(val), lab}, extra)); };
  const w = (ax, ay, bx, by, vf) => W.push({id: 1000 + W.length, a: {x: ax, y: ay}, b: {x: bx, y: by}, vf: !!vf});
  const gnd = (x, y) => p('GND', x, y, 0, '', '');
  const o = {load: null, target: null};
  if (k === 'mesh'){ p('V', 0, 80, 0, 42, 'V1'); p('R', 80, 40, 3, 6, 'R1'); p('R', 160, 80, 0, 3, 'R2'); p('R', 240, 40, 3, 4, 'R3'); p('V', 320, 80, 2, 10, 'V2'); gnd(160, 120); w(0, 40, 40, 40); w(120, 40, 200, 40); w(280, 40, 320, 40); w(0, 120, 320, 120); o.m = 'mesh'; }
  else if (k === 'nodal'){ p('I', 0, 80, 2, 3.1, 'I1'); p('R', 80, 80, 0, 2, 'R1'); p('R', 160, 40, 3, 5, 'R2'); p('R', 240, 80, 0, 1, 'R3'); p('I', 320, 80, 0, -1.4, 'I2'); gnd(160, 120); w(0, 40, 120, 40); w(200, 40, 320, 40); w(0, 120, 320, 120); o.m = 'nodal'; }
  else if (k === 'smesh'){ p('V', 0, 180, 0, 7, 'V1'); p('R', 80, 120, 3, 1, 'R1'); p('R', 240, 120, 3, 3, 'R2'); p('R', 160, 0, 3, 2, 'R3'); p('I', 160, 180, 0, 7, 'I1'); p('R', 320, 180, 0, 1, 'R4'); gnd(160, 240);
    w(0, 120, 0, 140); w(0, 220, 0, 240); w(0, 120, 40, 120); w(120, 120, 200, 120); w(280, 120, 320, 120); w(0, 0, 120, 0); w(200, 0, 320, 0); w(0, 0, 0, 120); w(320, 0, 320, 120); w(160, 120, 160, 140); w(160, 220, 160, 240); w(320, 120, 320, 140); w(320, 220, 320, 240); w(0, 240, 320, 240); o.m = 'mesh'; }
  else if (k === 'thev'){ p('G', 0, 80, 0, '', 'G1', {k: '0.25', ctl: 'R3'}); p('R', 80, 40, 0, 20, 'R1'); p('V', 80, 120, 0, 15, 'V1'); p('R', 160, 40, 0, 15, 'R2'); p('R', 160, 120, 0, 5, 'R3'); p('T', 240, 0, 0, '', 'a'); p('T', 240, 160, 0, '', 'b'); gnd(160, 160);
    w(0, 0, 0, 40); w(0, 120, 0, 160); w(0, 0, 240, 0); w(0, 160, 240, 160); o.m = 'thevenin'; }
  else if (k === 'lab'){ p('V', 0, 120, 0, 9, 'V1'); p('R', 40, 40, 3, 330, 'R1'); p('R', 120, 40, 3, 470, 'R3'); p('R', 160, 120, 0, '1k', 'R2'); p('R', 200, 40, 3, 330, 'R5'); p('R', 280, 40, 3, 470, 'R6'); p('V', 320, 120, 0, 3.7, 'V2'); p('R', 400, 120, 0, '1k', 'R4'); gnd(160, 200);
    w(0, 40, 0, 80); w(0, 160, 0, 200); w(160, 40, 160, 80); w(160, 160, 160, 200); w(320, 40, 320, 80); w(320, 40, 400, 40); w(400, 40, 400, 80); w(320, 160, 320, 200); w(400, 160, 400, 200); w(0, 200, 400, 200); o.m = 'nodal'; }
  else if (k === 'sp'){ p('V', 0, 80, 0, 12, 'V1'); p('R', 80, 40, 3, 4, 'R1'); p('R', 160, 80, 0, 6, 'R2'); p('R', 240, 80, 0, 3, 'R3'); gnd(0, 120); w(0, 40, 40, 40); w(120, 40, 240, 40); w(0, 120, 240, 120); o.m = 'seriesParallel'; }
  else if (k === 'bridge'){ p('V', 0, 120, 0, 10, 'V1'); p('R', 120, 80, 0, 1, 'R1'); p('R', 120, 160, 0, 2, 'R2'); p('R', 360, 80, 0, 3, 'R3'); p('R', 360, 160, 0, 4, 'R4'); p('R', 240, 120, 3, 5, 'R5'); gnd(0, 200);
    w(0, 80, 0, 40); w(0, 40, 360, 40); w(120, 120, 200, 120); w(280, 120, 360, 120); w(0, 160, 0, 200); w(0, 200, 360, 200); o.m = 'mesh'; }
  else if (k === 'supernode'){ // Hambley-style: 10 V between v1 and v2, v3 fixed by a 15 V source
    p('V', 120, 0, 1, 10, 'V1'); p('R', 40, 80, 0, 5, 'R1'); p('R', 200, 80, 0, 10, 'R2'); p('R', 280, 0, 3, 2, 'R3'); p('V', 360, 80, 0, -15, 'V2'); p('R', 200, -80, 3, 4, 'R4'); gnd(200, 120);
    w(40, 40, 40, 0); w(40, 0, 80, 0); w(160, 0, 240, 0); w(200, 0, 200, 40); w(320, 0, 360, 0); w(360, 0, 360, 40); w(40, 120, 360, 120); w(40, 0, 40, -80); w(40, -80, 160, -80); w(240, -80, 360, -80); w(360, -80, 360, 0); o.m = 'nodal'; }
  else if (k === 'dclc'){ p('V', 0, 40, 0, 12, 'Vs'); gnd(0, 80); p('R', 40, 0, 3, 2, 'R1'); p('L', 120, 0, 3, 1, 'L1'); p('C', 160, 40, 0, '100u', 'C1'); p('R', 240, 40, 0, 4, 'R2'); w(160, 0, 240, 0); w(0, 80, 240, 80); o.m = 'nodal'; }
  else if (k === 'rc'){ p('V', 0, 40, 0, 10, 'Vs'); gnd(0, 80); p('SW', 40, 0, 3, '', 'S1', {closed: true, tog: true}); p('R', 120, 0, 3, '2k', 'R1'); p('C', 160, 40, 0, '10u', 'C1'); p('R', 240, 40, 0, '3k', 'R2'); w(160, 0, 240, 0); w(0, 80, 240, 80); o.m = 'transient'; }
  else if (k === 'rcc'){ p('V', 0, 40, 0, 12, 'Vs'); gnd(0, 80); p('SW', 40, 0, 3, '', 'S1', {closed: false, tog: true}); p('R', 120, 0, 3, '1k', 'R1'); p('C', 160, 40, 0, '100u', 'C1'); w(0, 80, 160, 80); o.m = 'transient'; }
  else if (k === 'rl'){ p('V', 0, 40, 0, 12, 'Vs'); gnd(0, 80); p('SW', 40, 0, 3, '', 'S1', {closed: false, tog: true}); p('R', 120, 0, 3, 4, 'R1'); p('L', 160, 40, 0, 2, 'L1'); w(0, 80, 160, 80); o.m = 'transient'; }
  else if (k === 'rlc'){ p('V', 0, 40, 0, 12, 'Vs'); gnd(0, 80); p('SW', 40, 0, 3, '', 'S1', {closed: false, tog: true}); p('R', 120, 0, 3, 4, 'R1'); p('L', 200, 0, 3, 1, 'L1'); p('C', 240, 40, 0, '50m', 'C1'); w(0, 80, 240, 80); o.m = 'transient'; }
  else if (k === 'acrlc'){ p('V', 0, 40, 0, 230, 'Vs'); gnd(0, 80); p('R', 40, 0, 3, 40, 'R1'); p('L', 120, 0, 3, '200m', 'L1'); p('C', 160, 40, 0, '100u', 'C1'); w(0, 80, 160, 80); o.m = 'ac'; }
  else if (k === 'srct'){ p('V', 0, 40, 0, 12, 'V1'); gnd(0, 80); p('R', 40, 0, 3, 4, 'R1'); p('I', 80, 40, 2, 3, 'I1'); p('R', 160, 40, 0, 6, 'R2'); p('R', 200, 0, 3, 2, 'R3'); p('R', 240, 40, 0, 5, 'RL'); w(80, 0, 160, 0); w(0, 80, 240, 80); o.m = 'sourceTransform'; o.load = 7; }
  else if (k === 'opsat'){ p('OA', 0, 0, 0, '', 'OA1', {vp: '12', vn: '-12'}); p('R', -160, -40, 3, '1k', 'Rin'); p('R', 0, -120, 3, '10k', 'Rf'); p('V', -200, 40, 0, 2, 'Vs'); gnd(-200, 80); gnd(-80, 40); p('R', 80, 40, 0, '1k', 'RL'); gnd(80, 80);
    w(-120, -40, -80, -40); w(-80, -40, -40, -120, true); w(40, -120, 80, 0); w(-200, -40, -200, 0, true); o.m = 'nodal'; }
  else if (k === 'opinv'){ p('OA', 0, 0, 0, '', 'OA1'); p('R', -160, -40, 3, '1k', 'Rin'); p('R', 0, -120, 3, '10k', 'Rf'); p('V', -200, 40, 0, 1, 'Vs'); gnd(-200, 80); gnd(-80, 40); p('R', 80, 40, 0, '1k', 'RL'); gnd(80, 80);
    w(-120, -40, -80, -40); w(-80, -40, -40, -120, true); w(40, -120, 80, 0); w(-200, -40, -200, 0, true); o.m = 'nodal'; }
  else if (k === 'opnon'){ p('OA', 0, 0, 0, '', 'OA1'); p('V', -160, 80, 0, 2, 'Vs'); gnd(-160, 120); p('R', -160, -40, 1, '1k', 'Rg'); p('R', 0, -120, 1, '4k', 'Rf'); p('R', 80, 40, 0, '1k', 'RL'); gnd(80, 80); gnd(-200, 0);
    w(-160, 40, -80, 40); w(-120, -40, -80, -40); w(-200, -40, -200, 0, true); w(-80, -40, -40, -120, true); w(40, -120, 80, 0); o.m = 'nodal'; }
  else if (k === 'capeq'){ p('T', 0, 0, 0, '', 'a'); p('T', 0, 80, 0, '', 'b'); p('C', 40, 0, 3, '6u', 'C1'); p('C', 80, 40, 0, '1u', 'C2'); p('C', 160, 40, 0, '2u', 'C3'); w(80, 0, 160, 0); w(0, 80, 160, 80); o.m = 'seriesParallel'; }
  else if (k === 'diode'){ p('V', 0, 40, 0, 10, 'Vs'); gnd(0, 80); p('R', 40, 0, 3, '1k', 'R1'); p('D', 120, 40, 0, '', 'D1', {dk: 'diode', vf: '0.7'}); w(80, 0, 120, 0); w(0, 80, 120, 80); o.m = 'nodal'; }
  else if (k === 'zener'){ p('V', 0, 40, 0, 12, 'Vs'); gnd(0, 80); p('R', 40, 0, 3, '1k', 'R1'); p('D', 120, 40, 2, '', 'DZ', {dk: 'zener', vf: '0.7', vz: '5.1'}); p('R', 240, 40, 0, '2k', 'RL'); w(80, 0, 240, 0); w(0, 80, 240, 80); o.m = 'nodal'; }
  else if (k === 'led'){ p('V', 0, 40, 0, 5, 'Vs'); gnd(0, 80); p('R', 40, 0, 3, 150, 'R1'); p('D', 120, 40, 0, '', 'LED1', {dk: 'led', vf: '2'}); w(80, 0, 120, 0); w(0, 80, 120, 80); o.m = 'nodal'; }
  else if (k === 'bjt'){ p('V', 280, 40, 0, 12, 'Vcc'); gnd(280, 80); p('R', 160, 40, 0, '2k', 'RC'); p('Q', 160, 120, 0, '', 'Q1', {pol: 'npn', beta: '100', vbe: '0.7', vsat: '0.2'}); gnd(160, 160);
    p('R', 0, 120, 3, '100k', 'RB'); p('V', -80, 160, 0, 5, 'VBB'); gnd(-80, 200); w(160, 0, 280, 0); w(-80, 120, -40, 120); w(40, 120, 120, 120); o.m = 'nodal'; }
  else if (k === 'nmos'){ p('V', 280, 40, 0, 12, 'VDD'); gnd(280, 80); p('R', 160, 40, 0, '3k', 'RD'); p('M', 160, 120, 0, '', 'M1', {ch: 'n', vt: '2', K: '0.5m'}); gnd(160, 160);
    p('V', 80, 160, 0, 4, 'VG'); gnd(80, 200); w(160, 0, 280, 0); w(80, 120, 120, 120); o.m = 'nodal'; }
  else if (k === 'ntc'){ p('V', 0, 40, 0, 5, 'Vs'); p('R', 120, 40, 0, '10k', 'R1'); p('R', 120, 120, 0, '10k', 'RT', {look: 'therm', model: 'ntc', T: '25', B: '3950', sub: 'NTC thermistor'}); p('VM', 200, 120, 0, '', 'VM1'); gnd(120, 160);
    w(0, 0, 120, 0); w(0, 80, 0, 160); w(0, 160, 200, 160); w(120, 80, 200, 80); o.m = 'nodal'; }
  else if (k === 'pot'){ p('V', 0, 40, 0, 10, 'Vs'); gnd(0, 80); p('POT', 240, 40, 0, '10k', 'P1', {pos: '30'}); p('VM', 320, 80, 0, '', 'VM1'); gnd(320, 120); w(0, 0, 240, 0); w(0, 80, 240, 80); w(280, 40, 320, 40); o.m = 'nodal'; }
  else if (k === 'meters'){ p('V', 0, 40, 0, 12, 'Vs'); gnd(0, 80); p('AM', 120, 0, 3, '', 'A1'); p('FU', 240, 0, 3, '', 'FU1', {rating: '2'}); p('R', 320, 40, 0, 4, 'R1'); p('VM', 400, 40, 0, '', 'VM1'); w(0, 0, 80, 0); w(160, 0, 200, 0); w(280, 0, 400, 0); w(0, 80, 400, 80); o.m = 'nodal'; }
  else if (NETS[k]){ const [m, net, f] = NETS[k], D = X.fromNetlist(net); f && f(l => D.parts.find(q => q.lab === l)); if (k === 'ceamp' && !pure && EC.elec){ freq = '1k'; $('#efreq').value = freq; } if (pure) return {...D, m}; meth = m; EC.store && EC.store.set('elec.m', m); return D; }
  if (pure) return {parts: P, wires: W, load: o.load || null, target: null, m: o.m};
  if (o.m){ meth = o.m; EC.store && EC.store.set('elec.m', meth); }
  return {parts: P, wires: W, load: o.load || null, target: null};
}
$('#elib').addEventListener('click', () => EC.lib && EC.lib.open());
// a still picture of any circuit, for the Practice screen
function picture(q){ const keep = C; C = q; let g, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; try { g = q.wires.map(w => `<path class="ew" d="${wpath(w)}"/>`).join('') + junctions() + q.parts.map(p => `<g class="epart">${TW3(p.t) ? `<g transform="translate(${p.x} ${p.y}) rotate(${(p.rot || 0) * 90})${p.flip && p.t !== 'OA' ? ' scale(-1 1)' : ''}">${body(p)}</g>` : ''}${upright(p)}</g>`).join(''); } finally { C = keep; }
  q.parts.forEach(p => { x0 = Math.min(x0, p.x - 60); x1 = Math.max(x1, p.x + 95); y0 = Math.min(y0, p.y - 62); y1 = Math.max(y1, p.y + 58); }); return `<svg class="epic" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" style="max-width:${Math.round((x1 - x0) * 1.3)}px" role="img" aria-label="Circuit">${g}</svg>`; }
EC.elec = {example: k => preset(k, true), picture, open: (q, m) => { C = {parts: q.parts.map(p => ({...p})), wires: q.wires.map(w => ({...w})), load: null, target: null}; reId(); sel = null; if (m) meth = m; save(); EC.go('elec'); setMeth(meth); fit(); }, arm(t, name, props){ setArm(t, false); lib = {name, props}; hint(); }, show(){ view(); if (!this.fitted){ this.fitted = true; fit(); } setMeth(meth); }, get: () => C, flow: () => FL.state(), toScreen: (x, y) => { const r = svg.getBoundingClientRect(); return [r.left + (x - cam.x) * cam.z, r.top + (y - cam.y) * cam.z]; }, load: k => { C = preset(k); reId(); sel = null; save(); setMeth(meth); fit(); }};
$('#etabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.m === meth));
})();
