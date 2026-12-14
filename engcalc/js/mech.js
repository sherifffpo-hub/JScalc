/* Machine Design app (MSE241): one tab per topic, a problem picker, inputs, and a live worked solution
   from EC.mechcalc. Every lecture example is a preset you can load and then change. */
(function(){
'use strict';
const {$, $$} = EC;
const M = EC.mechcalc, f = M.f;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

// field: [key, label, unit, type] — type: n (number, default), l (list "a, b, c"), p (rows "a,b; c,d"), t (text), s:opt1|opt2 (select), c (checkbox)
const P = {
 screw: {name: 'Power Screw', items: [
  {id: 'screw', name: 'Screw jack / lead screw', fn: 'screw',
   fields: [['W', 'Load W', 'N'], ['p', 'Pitch p', 'mm'], ['D', 'Mean diameter D', 'mm'], ['mu', 'Thread friction μ', ''], ['starts', 'Number of starts', ''], ['R', 'Handle / lever radius R (optional)', 'mm'], ['muc', 'Collar friction μc (optional)', ''], ['Rc', 'Collar mean radius Rc (optional)', 'mm']],
   sum: [['alpha', 'Helix angle α', '°'], ['phi', 'Friction angle φ', '°'], ['Tr', 'Torque to raise', 'N·mm'], ['Tl', 'Torque to lower', 'N·mm'], ['FEr', 'Effort to raise', 'N'], ['FEl', 'Effort to lower', 'N'], ['eta', 'Efficiency', '%', 100], ['selfLock', 'Self-locking', '']],
   ex: [['Lead screw: 4 kN, p 3, D 12, μ 0.2', {W: 4000, p: 3, D: 12, mu: 0.2}], ['Screw jack: 6 kN, p 5, D 25, μ 0.25, R 500', {W: 6000, p: 5, D: 25, mu: 0.25, R: 500}],
     ['SA Q2: 500 N, p 6.38, D 30, μ 0.51', {W: 500, p: 6.38, D: 30, mu: 0.51}], ['SA Q4: turnbuckle 600 N, p 2, D 10, μ 0.2 (×2 threads)', {W: 600, p: 2, D: 10, mu: 0.2}],
     ['SA Q5/6: 500 kg, p 10, D 50, μ 0.15, R 400', {W: 4905, p: 10, D: 50, mu: 0.15, R: 400}], ['SA Q7/8: 200 kg, p 8, D 30, μ 0.2', {W: 1962, p: 8, D: 30, mu: 0.2}]]},
  {id: 'incline', name: 'Block on an inclined plane', fn: 'incline',
   fields: [['W', 'Weight W', 'N'], ['theta', 'Plane angle θ', '°'], ['mu', 'Friction μ', '']],
   sum: [['phi', 'Friction angle φ', '°'], ['up', 'Force to push up (parallel)', 'N'], ['down', 'Force to push down', 'N'], ['selfLock', 'Stays at rest by itself', '']],
   ex: [['80 N, 12°, μ 0.4', {W: 80, theta: 12, mu: 0.4}], ['SA Q1: 60 N, 20°, μ 0.2', {W: 60, theta: 20, mu: 0.2}], ['SA Q3: 600 N, 12°, μ 0.41', {W: 600, theta: 12, mu: 0.41}]]},
  {id: 'slip', name: 'μ from the slipping angle', fn: 'slipAngle', fields: [['theta', 'Angle at which the block slides', '°']], sum: [['mu', 'μ', '']], ex: [['Slides at 13°', {theta: 13}]]}]},
 fits: {name: 'Fits & Tolerances', items: [
  {id: 'fit', name: 'Fit from its designation', fn: 'fit', fields: [['fit', 'Fit (e.g. 30H7/p6, 40G7/h6)', '', 't']],
   build: v => { const q = M.parseFit(v.fit || ''); if (!q) throw new Error('Write the fit as  size + hole + grade / shaft + grade, e.g. 30H7/p6'); return q; },
   sum: [['type', 'Type', ''], ['ES', 'Hole ES', 'µm'], ['EI', 'Hole EI', 'µm'], ['es', 'Shaft es', 'µm'], ['ei', 'Shaft ei', 'µm'], ['Hmax', 'Max hole', 'mm', 0, 7], ['Hmin', 'Min hole', 'mm', 0, 7], ['Smax', 'Max shaft', 'mm', 0, 7], ['Smin', 'Min shaft', 'mm', 0, 7], ['cMax', 'Max clearance (− = interference)', 'mm'], ['cMin', 'Min clearance (− = interference)', 'mm']],
   draw: 'fit',
   ex: [['30H7/p6', {fit: '30H7/p6'}], ['40H11/c11', {fit: '40H11/c11'}], ['50H7/g6', {fit: '50H7/g6'}], ['20H7/p6', {fit: '20H7/p6'}], ['40G7/h6 (shaft basis)', {fit: '40G7/h6'}], ['100H7/p6 (bush)', {fit: '100H7/p6'}], ['50H7/f7', {fit: '50H7/f7'}], ['50H7/j6', {fit: '50H7/j6'}], ['50H7/n6', {fit: '50H7/n6'}], ['30H7/m6', {fit: '30H7/m6'}], ['25K7/h6', {fit: '25K7/h6'}], ['25U7/h6', {fit: '25U7/h6'}]]},
  {id: 'tolunit', name: 'Tolerance unit & IT grade', fn: 'tolunit', fields: [['D', 'Size D', 'mm'], ['g', 'IT grade', '']],
   run: v => { const u = M.tolUnit(v.D), it = M.IT(v.D, v.g); if (!u.r) throw new Error('Size must be 0–500 mm'); return {ans: {i: u.i, Dm: u.Dm, it}, steps: [['Size step', [`${f(v.D)} mm lies in ${u.r.lo}–${u.r.hi} mm ⇒ D = √(${u.r.lo || 1} × ${u.r.hi}) = ${f(u.Dm)} mm`]], ['Tolerance unit', [`i = 0.45 ∛D + 0.001 D = <b>${f(u.i)} µm</b>`]], [`IT${v.g}`, [`From the ISO 286 table: <b>${it} µm</b>`]]]}; },
   sum: [['i', 'Tolerance unit i', 'µm'], ['it', 'IT value', 'µm']], ex: [['100 mm, IT7', {D: 100, g: 7}], ['30 mm, IT6', {D: 30, g: 6}]]}]},
 rough: {name: 'Roughness', items: [
  {id: 'rough', name: 'Ra, grade, symbol, process', fn: 'roughness', fields: [['h', 'Heights from the mean line h₁, h₂, … (or leave empty)', 'µm', 'l'], ['Ra', 'or Ra directly', 'µm']],
   build: v => v.h && v.h.length ? {h: v.h} : {Ra: v.Ra},
   sum: [['Ra', 'Ra', 'µm'], ['grade', 'Grade', ''], ['value', 'Standard value', 'µm']],
   ex: [['Ra = 1.2 µm', {Ra: 1.2}], ['h = 2, −3, 1, −2 µm', {h: [2, -3, 1, -2]}]]}]},
 spring: {name: 'Springs', items: [
  {id: 'scheck', name: 'Stress & deflection of a spring', fn: 'springCheck',
   fields: [['W', 'Load W', 'N'], ['D', 'Mean coil diameter D', 'mm'], ['Do', 'or outer diameter Do', 'mm'], ['d', 'Wire diameter d', 'mm'], ['n', 'Active turns n (for deflection)', ''], ['G', 'Modulus of rigidity G', 'MPa'], ['tauAllow', 'Allowable τ (optional)', 'MPa']],
   sum: [['C', 'Spring index C', ''], ['K', 'Wahl factor K', ''], ['tauK', 'τ max (Wahl)', 'MPa'], ['tauKs', 'τ (shear factor Ks only)', 'MPa'], ['delta', 'Deflection δ', 'mm'], ['k', 'Stiffness k', 'N/mm']],
   ex: [['Ex 23.1: 500 N, D 50, d 5', {W: 500, D: 50, d: 5}], ['Clutch: 180 N, D 60, d 6, n 4, G 80 GPa', {W: 180, D: 60, d: 6, n: 4, G: 80000}]]},
  {id: 'smax', name: 'Largest load for a spring', fn: 'springMaxLoad', fields: [['D', 'Mean diameter D', 'mm'], ['Do', 'or outer diameter Do', 'mm'], ['d', 'Wire d', 'mm'], ['tau', 'Allowable τ', 'MPa'], ['G', 'G', 'MPa']],
   sum: [['C', 'C', ''], ['K', 'Wahl K', ''], ['Wk', 'W max (Wahl)', 'N'], ['Wks', 'W max (Ks)', 'N']], ex: [['Ex 23.2: Do 75, d 6, τ 350', {Do: 75, d: 6, tau: 350, G: 84000}]]},
  {id: 'sdesign', name: 'Design a spring (W1 → W2 over δ)', fn: 'springDesign',
   fields: [['W1', 'Initial load W₁', 'N'], ['W2', 'Final load W₂', 'N'], ['dl', 'Compression between them δ', 'mm'], ['C', 'Spring index C', ''], ['tau', 'Allowable τ', 'MPa'], ['G', 'G', 'MPa'], ['ends', 'Ends', '', 's:sqground|squared|ground|plain'], ['wahlK', 'Use the Wahl factor when sizing d', '', 'c']],
   sum: [['d', 'Wire (SWG)', 'mm'], ['swg', 'SWG no.', ''], ['D', 'Mean D', 'mm'], ['Do', 'Outer Do', 'mm'], ['n', 'Active turns', ''], ['nt', 'Total turns', ''], ['Ls', 'Solid length', 'mm'], ['Lf', 'Free length', 'mm'], ['p', 'Pitch', 'mm'], ['tauK', 'τ at W₂ (Wahl)', 'MPa']],
   ex: [['Ex 23.6: 2250→2750 N in 6 mm, C 5, τ 420', {W1: 2250, W2: 2750, dl: 6, C: 5, tau: 420, G: 84000, ends: 'sqground'}]]},
  {id: 'sindex', name: 'Spring index from deflection', fn: 'springIndex', fields: [['W', 'Load W', 'N'], ['dl', 'Deflection δ', 'mm'], ['n', 'Active turns n', ''], ['G', 'G', 'MPa'], ['d', 'Wire d', 'mm']],
   sum: [['C', 'C', ''], ['D', 'D', 'mm'], ['Do', 'Do', 'mm'], ['tau', 'τ max', 'MPa']], ex: [['Ex 23.3: 1 kN, 80 mm, 30 turns, d 4', {W: 1000, dl: 80, n: 30, G: 85000, d: 4}]]}]},
 rivet: {name: 'Rivets', items: [
  {id: 'rjoint', name: 'Strength & efficiency of a joint', fn: 'rivetJoint',
   fields: [['t', 'Plate thickness t', 'mm'], ['d', 'Rivet (hole) diameter d', 'mm'], ['p', 'Pitch p', 'mm'], ['n', 'Rivets per pitch length', ''], ['shear', 'Shear', '', 's:single|double|double175'], ['st', 'σt', 'MPa'], ['tau', 'τ', 'MPa'], ['sc', 'σc', 'MPa'], ['fos', 'Factor of safety (if σ are ultimate)', '']],
   sum: [['Pt', 'Tearing Pt', 'N'], ['Ps', 'Shearing Ps', 'N'], ['Pc', 'Crushing Pc', 'N'], ['S', 'Strength of joint', 'N'], ['eta', 'Efficiency η', '%', 100], ['mode', 'Fails by', '']],
   ex: [['Ex 9.1: t 15, d 25, p 75, double riveted, FOS 4', {t: 15, d: 25, p: 75, n: 2, st: 400, tau: 320, sc: 640, fos: 4}], ['Ex 9.2: t 6, d 20, p 50, single', {t: 6, d: 20, p: 50, n: 1, st: 120, tau: 90, sc: 180}], ['Ex 9.2b: double riveted, p 65', {t: 6, d: 20, p: 65, n: 2, st: 120, tau: 90, sc: 180}]]},
  {id: 'rstruct', name: 'Structural joint design (Unwin)', fn: 'rivetStructural',
   fields: [['b', 'Plate width b', 'mm'], ['t', 'Thickness t', 'mm'], ['st', 'σt', 'MPa'], ['tau', 'τ', 'MPa'], ['sc', 'σc', 'MPa'], ['rows', 'Rivets per row, from the outside', '', 'l'], ['strap', 'Butt straps', '', 's:double|single']],
   sum: [['d', 'Hole d', 'mm'], ['rivet', 'Rivet', 'mm'], ['n', 'Number of rivets', ''], ['t1', 'Strap thickness', 'mm'], ['S', 'Strength of joint', 'N'], ['eta', 'Efficiency', '%', 100], ['pitch', 'Pitch 3d+5', 'mm'], ['m', 'Margin 1.5d', 'mm'], ['rowd', 'Row distance 2.5d', 'mm']],
   ex: [['Ex 9.11: 200 × 12.5 tie bar, rows 1-2-2', {b: 200, t: 12.5, st: 80, tau: 65, sc: 160, rows: [1, 2, 2]}], ['Ex 9.12: 350 × 20, rows 1-2-3-3', {b: 350, t: 20, st: 90, tau: 60, sc: 150, rows: [1, 2, 3, 3]}]]},
  {id: 'recc', name: 'Eccentric load on a rivet / bolt group', fn: 'eccentric',
   fields: [['pts', 'Fastener positions x,y; x,y; …', 'mm', 'p'], ['P', 'Load P', 'N'], ['e', 'Eccentricity e from G (or give the load point)', 'mm'], ['lx', 'Load point x', 'mm'], ['ly', 'Load point y', 'mm'], ['ang', 'Load direction (−90 = down)', '°'], ['tau', 'Allowable τ (to size d)', 'MPa'], ['sc', 'Allowable σc (crushing)', 'MPa'], ['t', 'Plate t (crushing)', 'mm'], ['d', 'Known d (to find P max)', 'mm'], ['mu', 'Friction μ (friction-grip bolts)', '']],
   sum: [['Ps', 'Direct load each', 'N'], ['M', 'Moment', 'N·mm', 1, 4, true], ['Rmax', 'Largest resultant', 'N'], ['worst', 'On fastener #', ''], ['dReq', 'Required d', 'mm'], ['hole', 'Std hole', 'mm'], ['rivet', 'Std rivet', 'mm'], ['crush', 'Crushing stress', 'MPa'], ['Pmax', 'P max', 'N'], ['Pex', 'Axial bolt force', 'N']],
   draw: 'group',
   ex: [['Ex 9.14: 7 rivets, 50 kN at 400 mm', {pts: [[0, 200], [100, 200], [200, 200], [200, 100], [200, 0], [0, 0], [0, 100]], P: 50000, e: 400, tau: 65, sc: 120, t: 25}], ['Ex 9.16: 4 in a row, load over #2, d 20', {pts: [[-300, 0], [-100, 0], [100, 0], [300, 0]], P: 1, ang: -90, lx: -100, ly: 0, tau: 100, d: 20}], ['Steel structure: 6 bolts, 60 kN at 200 mm, μ 0.2', {pts: [[-50, 75], [50, 75], [-50, 0], [50, 0], [-50, -75], [50, -75]], P: 60000, e: 200, mu: 0.2}]]}]},
 bolt: {name: 'Bolts', items: [
  {id: 'btorque', name: 'Tightening torque', fn: 'boltTorque', fields: [['d', 'Nominal d', 'mm'], ['p', 'Pitch p', 'mm'], ['Fa', 'Pre-load Fa', 'N'], ['mu', 'Friction μ', ''], ['beta', 'Half thread angle β', '°'], ['di', 'Core dᵢ (default 0.85d)', 'mm']],
   sum: [['mu1', 'μ′', ''], ['tanA', 'tan α', ''], ['T1', 'Thread torque T₁', 'N·mm'], ['T2', 'Collar torque T₂', 'N·mm'], ['T', 'Total T', 'N·mm']],
   ex: [['M12×1.25, 6.8 kN', {d: 12, p: 1.25, Fa: 6800, mu: 0.2, beta: 30}], ['M12×1.25, 2.4 kN', {d: 12, p: 1.25, Fa: 2400, mu: 0.2, beta: 30}], ['M12×1.25, 14 kN', {d: 12, p: 1.25, Fa: 14000, mu: 0.2, beta: 30}]]},
  {id: 'bvessel', name: 'Cover bolts of a pressure vessel', fn: 'vesselBolts', fields: [['p', 'Pressure p', 'MPa'], ['D', 'Effective diameter D', 'mm'], ['n', 'Number of bolts', '']],
   sum: [['A', 'Area', 'mm²'], ['Pex', 'External load per bolt', 'N']], ex: [['2 MPa, D 150, 8 bolts', {p: 2, D: 150, n: 8}], ['Valve: 3 MPa, D 75, 8 bolts', {p: 3, D: 75, n: 8}]]},
  {id: 'bstiff', name: 'Stiffness of bolt / joint', fn: 'stiffness', fields: [['segs', 'Segments L, d, E; L, d, E; …', 'mm, mm, MPa', 'p']], sum: [['C', 'Stiffness', 'N/mm']],
   ex: [['Stud: 8/10.2, 23/12, 15/10.2 (steel)', {segs: [[8, 10.2, 210e3], [23, 12, 210e3], [15, 10.2, 210e3]]}]]},
  {id: 'bloads', name: 'Pre-load, maximum load & check', fn: 'boltLoads',
   fields: [['Pex', 'External load P_ex', 'N'], ['Pr', 'Residual load P_r', 'N'], ['prPct', 'or P_r as % of P_ex', '%'], ['Cb', 'Bolt stiffness C_b', 'N/mm'], ['Cj', 'Joint stiffness C_j', 'N/mm'], ['d', 'Bolt d (for stresses)', 'mm'], ['grade', 'Grade', '', 's:|3.6|4.6|4.8|5.6|5.8|6.8|8.8|9.8|10.9|12.9'], ['T1', 'Thread torque T₁ (assembly)', 'N·mm'], ['n', 'Factor of safety', '']],
   sum: [['Pi', 'Initial tension P_i', 'N'], ['Pmax', 'Max bolt load', 'N'], ['sig', 'σ assembly', 'MPa'], ['tc', 'τ combined', 'MPa'], ['syReq', 'σy needed', 'MPa'], ['Pall', 'Allowable load', 'N'], ['nWork', 'Working FOS', '']],
   ex: [['Cylinder head: P_ex 4417, P_r 80 %', {Pex: 4417, prPct: 80, Cb: 4.33e5, Cj: 11e5}], ['… with M12, grade 8.8, T₁ 10 N·m', {Pex: 4417, prPct: 80, Cb: 4.33e5, Cj: 11e5, d: 12, grade: '8.8', T1: 10152, n: 2}]]},
  {id: 'btilt', name: 'Bracket tilting about an edge', fn: 'tilting',
   fields: [['W', 'Load W', 'N'], ['L', 'Arm L from the tilting edge', 'mm'], ['rows', 'Rows: distance, bolts; …', 'mm', 'p'], ['Fn', 'Direct normal (pull) load', 'N'], ['Fs', 'Direct shear load (friction)', 'N'], ['mu', 'Friction μ', ''], ['nb', 'Total bolts (if not the sum of rows)', '']],
   sum: [['M', 'Moment', 'N·mm'], ['S', 'Σ n l²', 'mm²'], ['Ft', 'Tilting load on far bolt', 'N'], ['Pex', 'External load on critical bolt', 'N']],
   ex: [['Tap bolts: 30 kN, L 240, 2 bolts at 100', {W: 30000, L: 240, rows: [[100, 2]], Fn: 30000}], ['Jib (per N of load): L 200, rows 80/240', {W: 1, L: 200, rows: [[80, 2], [240, 2]]}], ['Bench press: L 550, 2 bolts at 300', {W: 1, L: 550, rows: [[300, 2]], Fn: 1}]]},
  {id: 'bsod', name: 'Fatigue (Soderberg)', fn: 'soderberg', fields: [['Fmax', 'F max', 'N'], ['Fmin', 'F min', 'N'], ['A', 'Stress area A', 'mm²'], ['sy', 'σy', 'MPa'], ['se', 'Endurance σen', 'MPa']],
   sum: [['sm', 'σ mean', 'MPa'], ['sv', 'σ variable', 'MPa'], ['n', 'Factor of safety', '']], ex: [['10 kN ↔ 0, A 84, σy 640, σen 200', {Fmax: 10000, Fmin: 0, A: 84, sy: 640, se: 200}]]}]},
 weld: {name: 'Welds', items: [
  {id: 'fillet', name: 'Fillet welds (transverse / parallel)', fn: 'fillet',
   fields: [['find', 'Find', '', 's:P|lp|lt|s'], ['s', 'Weld size s', 'mm'], ['P', 'Load P', 'N'], ['nt', 'Transverse welds', ''], ['lt', 'Length of each transverse', 'mm'], ['np', 'Parallel welds', ''], ['lp', 'Length of each parallel', 'mm'], ['st', 'σt', 'MPa'], ['tau', 'τ', 'MPa'], ['kt', 'Stress conc. transverse (fatigue)', ''], ['kp', 'Stress conc. parallel (fatigue)', ''], ['add', 'Start/stop allowance', 'mm']],
   sum: [['P', 'Load', 'N'], ['l', 'Length of each weld', 'mm'], ['lTot', 'With allowance', 'mm'], ['s', 'Weld size', 'mm']],
   ex: [['Ex 10.1: 80 kN, 2 parallel, s 10, τ 55', {find: 'lp', s: 10, P: 80000, tau: 55, np: 2}], ['Ex 10.4: 50 kN, s 12.5, τ 56', {find: 'lp', s: 12.5, P: 50000, tau: 56, np: 2}], ['… fatigue (K = 2.7)', {find: 'lp', s: 12.5, P: 50000, tau: 56, kp: 2.7, np: 2}], ['Two transverse 100 mm, s 10, σt 70', {find: 'P', s: 10, st: 70, nt: 2, lt: 100}]]},
  {id: 'fplate', name: 'Plate: 1 transverse + 2 parallel welds', fn: 'filletPlate', fields: [['b', 'Plate width b', 'mm'], ['t', 'Thickness t (= weld size)', 'mm'], ['st', 'σt', 'MPa'], ['tau', 'τ', 'MPa'], ['kt', 'K transverse (fatigue)', ''], ['kp', 'K parallel (fatigue)', ''], ['add', 'Allowance', 'mm']],
   sum: [['P', 'Plate load', 'N'], ['l1', 'Transverse length', 'mm'], ['P1', 'Carried by transverse', 'N'], ['l2', 'Each parallel', 'mm'], ['l2Tot', 'Each parallel + allowance', 'mm']],
   ex: [['Ex 10.5: 75 × 12.5, static', {b: 75, t: 12.5, st: 70, tau: 56}], ['Ex 10.6: fatigue', {b: 75, t: 12.5, st: 70, tau: 56, kt: 1.5, kp: 2.7}], ['120 × 15, fatigue', {b: 120, t: 15, st: 70, tau: 56, kt: 1.5, kp: 2.7}]]},
  {id: 'fcirc', name: 'Circular weld: torsion / bending', fn: 'circularWeld', fields: [['d', 'Rod diameter d', 'mm'], ['s', 'Weld size s', 'mm'], ['T', 'Torque T (or leave empty)', 'N·mm'], ['Mb', 'Bending moment M (or empty)', 'N·mm'], ['tau', 'Allowable τ (find T)', 'MPa'], ['sb', 'Allowable σb (find M)', 'MPa']],
   sum: [['tau', 'τ', 'MPa'], ['sb', 'σb', 'MPa'], ['T', 'T max', 'N·mm'], ['M', 'M max', 'N·mm']], ex: [['Ex 10.2: d 50, s 10, τ 80', {d: 50, s: 10, tau: 80}]]},
  {id: 'flong', name: 'Two long welds in torsion', fn: 'longWeldTorsion', fields: [['l', 'Weld length l', 'mm'], ['s', 'Weld size s', 'mm'], ['T', 'Torque T (or empty)', 'N·mm'], ['tau', 'Allowable τ (find T)', 'MPa']],
   sum: [['tau', 'τ', 'MPa'], ['T', 'T max', 'N·mm']], ex: [['Ex 10.3: l 1000, s 15, τ 80', {l: 1000, s: 15, tau: 80}]]},
  {id: 'butt', name: 'Butt weld in tension', fn: 'buttWeld', fields: [['t', 'Throat t (t₁ for double-V)', 'mm'], ['t2', 't₂ (double-V, optional)', 'mm'], ['l', 'Length l', 'mm'], ['st', 'σt', 'MPa']], sum: [['P', 'Load', 'N']], ex: [['t 10, l 100, σt 100', {t: 10, l: 100, st: 100}]]},
  {id: 'eweld', name: 'Eccentric weld group', fn: 'eccWeld',
   fields: [['lines', 'Weld lines x1,y1,x2,y2; …', 'mm', 'p'], ['P', 'Load P', 'N'], ['lx', 'Load point x', 'mm'], ['ly', 'Load point y', 'mm'], ['ang', 'Direction (−90 = down)', '°'], ['s', 'Weld size s (find τ)', 'mm'], ['tau', 'Allowable τ (find s / P)', 'MPa']],
   sum: [['Lt', 'Total length', 'mm'], ['Ju', 'J per unit throat', 'mm³'], ['M', 'Moment', 'N·mm', 1, 4, true], ['unit', 'τ·t at worst point', 'N/mm'], ['tau', 'τ max', 'MPa'], ['s', 'Required s', 'mm'], ['Pmax', 'P max', 'N']],
   draw: 'weld',
   ex: [['Self-study 1: two 100 mm welds 125 apart, 16 kN at 350', {lines: [[0, 62.5, 100, 62.5], [0, -62.5, 100, -62.5]], P: 16000, lx: 350, ly: 0, s: 10}]]}]}
};

const TOP = Object.keys(P);
let cur = EC.store.get('mech', {top: 'screw', item: {}, vals: {}});
const root = $('#v-mech');
root.innerHTML = `<div class="tabs" id="mtabs" role="tablist">${TOP.map(k => `<button role="tab" data-t="${k}">${P[k].name}</button>`).join('')}</div>
<div class="mwrap"><div class="mside scroll"><div class="mitems" id="mitems"></div><div id="mform" class="mform"></div></div>
<div class="mout scroll paper"><div id="msum" class="msum"></div><div id="mdraw"></div><div class="eout" id="mres"></div></div></div>`;
const item = () => { const t = P[cur.top] || P.screw; return t.items.find(i => i.id === cur.item[cur.top]) || t.items[0]; };

function parse(type, s){
  s = String(s ?? '').trim();
  if (type === 't' || (type && type.startsWith('s:'))) return s;
  if (s === '') return undefined;
  const num = x => { let v; try { v = Number(window.math ? math.evaluate(x.replace(/−/g, '-').replace(/×/g, '*')) : x); } catch (e) { v = NaN; } if (!isFinite(v)) throw new Error(`“${x}” is not a number`); return v; };
  if (type === 'l') return s.split(/[,\s]+/).filter(Boolean).map(num);
  if (type === 'p') return s.split(/[;\n]+/).map(r => r.trim()).filter(Boolean).map(r => r.split(/[,\s]+/).filter(Boolean).map(num));
  return num(s);
}
const show = (type, v) => v == null ? '' : type === 'l' ? v.join(', ') : type === 'p' ? v.map(r => r.join(', ')).join('; ') : String(v);

function renderForm(){
  $$('#mtabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === cur.top));
  const it = item(), t = P[cur.top];
  $('#mitems').innerHTML = t.items.map(i => `<button class="btn sm" aria-pressed="${i.id === it.id}" data-i="${i.id}">${i.name}</button>`).join('');
  const vals = cur.vals[it.id] || it.ex[0][1];
  $('#mform').innerHTML = `<label class="field wide">Lecture example<select class="inp" id="mex"><option value="">— load an example —</option>${it.ex.map((e, k) => `<option value="${k}">${esc(e[0])}</option>`).join('')}</select></label>` +
    it.fields.map(([k, l, u, ty]) => {
      if (ty === 'c') return `<label class="mchk wide"><input type="checkbox" data-k="${k}" ${vals[k] ? 'checked' : ''}> ${l}</label>`;
      if (ty && ty.startsWith('s:')) return `<label class="field">${l}<select class="inp" data-k="${k}">${ty.slice(2).split('|').map(o => `<option ${String(vals[k] ?? '') === o ? 'selected' : ''} value="${o}">${o || '—'}</option>`).join('')}</select></label>`;
      const big = ty === 'p' || ty === 'l';
      return `<label class="field${big || ty === 't' ? ' wide' : ''}"><span>${l}${u ? ` <span class="u">[${u}]</span>` : ''}</span>${big ? `<textarea class="inp" rows="2" data-k="${k}" data-ty="${ty}">${esc(show(ty, vals[k]))}</textarea>` : `<input class="inp" inputmode="${ty === 't' ? 'text' : 'decimal'}" data-k="${k}" data-ty="${ty || 'n'}" value="${esc(show(ty, vals[k]))}" autocomplete="off">`}</label>`;
    }).join('') + `<p class="hint wide">Units: N, mm, MPa (N/mm²), N·mm. Fields accept expressions such as <span class="mono">500*9.81</span>. Answers update as you type.</p>`;
  solve();
}
function read(){
  const it = item(), v = {};
  $$('#mform [data-k]').forEach(el => { const k = el.dataset.k, f0 = it.fields.find(q => q[0] === k), ty = f0[3];
    if (ty === 'c') v[k] = el.checked; else { const x = parse(ty, el.value); if (x !== undefined && x !== '') v[k] = x; } });
  return v;
}
const fmtV = (x, scale, sig, abs) => typeof x === 'boolean' ? (x ? 'yes' : 'no') : typeof x === 'number' ? f((abs ? Math.abs(x) : x) * (scale || 1), sig || 4) : esc(x);
function solve(){
  const it = item(); let v, r;
  try {
    v = read(); cur.vals[it.id] = v; EC.store.set('mech', cur);
    const args = it.build ? it.build(v) : v;
    r = it.run ? it.run(v) : M[it.fn](args);
    const bad = Object.entries(r.ans).find(([k, x]) => typeof x === 'number' && Number.isNaN(x) && it.sum.some(s => s[0] === k));
    $('#msum').innerHTML = `<div class="ans">${it.sum.filter(([k]) => r.ans[k] != null && !(typeof r.ans[k] === 'number' && Number.isNaN(r.ans[k]))).map(([k, l, u, sc, sig, abs]) => `<div><span>${l}</span><b>${fmtV(r.ans[k], sc === 100 ? 100 : 1, sig, abs)}</b>${u ? ` <i>${u}</i>` : ''}</div>`).join('')}</div>` + (bad ? `<p class="hint">Some results need more inputs.</p>` : '');
    $('#mres').innerHTML = r.steps.map(([t, ls]) => `<div class="st"><h4>${t}</h4>${ls.filter(Boolean).map(l => `<div class="eq">${l}</div>`).join('')}</div>`).join('');
    $('#mdraw').innerHTML = it.draw ? draw(it.draw, args, r.ans) : '';
  } catch (e) {
    $('#msum').innerHTML = `<p class="err">${esc(e.message || e)}</p>`; $('#mres').innerHTML = ''; $('#mdraw').innerHTML = '';
  }
}
// ---------- small diagrams ----------
function draw(kind, a, ans){
  if (kind === 'fit'){
    const z = [['Hole', ans.EI, ans.ES, 'var(--g1)'], ['Shaft', ans.ei, ans.es, 'var(--g2)']];
    const lo = Math.min(0, ans.EI, ans.ei), hi = Math.max(0, ans.ES, ans.es), H = 150, y = v => 15 + (hi - v) / ((hi - lo) || 1) * (H - 30);
    return `<svg class="mfig" viewBox="0 0 320 ${H}"><line x1="10" x2="310" y1="${y(0)}" y2="${y(0)}" stroke="var(--ink)" stroke-dasharray="4 3"/><text x="12" y="${y(0) - 4}">0 line (${f(a.D)} mm)</text>` +
      z.map(([n, l, h, c], i) => `<rect x="${110 + i * 90}" y="${y(h)}" width="70" height="${Math.max(2, y(l) - y(h))}" fill="${c}" fill-opacity=".35" stroke="${c}"/><text x="${145 + i * 90}" y="${y(h) - 4}" text-anchor="middle">${n} ${h > 0 ? '+' : ''}${f(h)}</text><text x="${145 + i * 90}" y="${y(l) + 13}" text-anchor="middle">${l > 0 ? '+' : ''}${f(l)} µm</text>`).join('') + `</svg>`;
  }
  const pts = kind === 'group' ? a.pts : a.lines.flatMap(l => [[l[0], l[1]], [l[2], l[3]]]);
  const all = pts.concat(a.lx != null && a.ly != null ? [[a.lx, a.ly]] : a.e != null ? [[ans.gx + a.e, ans.gy]] : []);
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), sp = Math.max(x1 - x0, y1 - y0, 1), W = 320, H = 200, s = Math.min((W - 60) / ((x1 - x0) || sp), (H - 60) / ((y1 - y0) || sp));
  const X = x => 30 + (x - x0) * s + ((W - 60) - (x1 - x0) * s) / 2, Y = y => H - 30 - (y - y0) * s - ((H - 60) - (y1 - y0) * s) / 2;
  const lp = a.lx != null && a.ly != null ? [a.lx, a.ly] : a.e != null ? [ans.gx + a.e, ans.gy] : null, ang = (a.ang ?? -90) * Math.PI / 180;
  let g = '';
  if (kind === 'group') g += pts.map((p, i) => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="7" fill="${i + 1 === ans.worst ? 'var(--g2)' : 'var(--panel)'}" stroke="var(--ink)" stroke-width="1.6"/><text x="${X(p[0]) + 9}" y="${Y(p[1]) - 7}">${i + 1}</text>`).join('');
  else g += a.lines.map(l => `<line x1="${X(l[0])}" y1="${Y(l[1])}" x2="${X(l[2])}" y2="${Y(l[3])}" stroke="var(--g1)" stroke-width="5" stroke-linecap="round"/>`).join('');
  g += `<path d="M${X(ans.gx) - 6} ${Y(ans.gy)}h12M${X(ans.gx)} ${Y(ans.gy) - 6}v12" stroke="var(--g3)" stroke-width="2"/><text x="${X(ans.gx) + 6}" y="${Y(ans.gy) + 15}" fill="var(--g3)">G</text>`;
  if (lp) { const ex = X(lp[0]), ey = Y(lp[1]), bx = ex - Math.cos(ang) * 40, by = ey + Math.sin(ang) * 40;
    g += `<line x1="${bx}" y1="${by}" x2="${ex}" y2="${ey}" stroke="var(--g2)" stroke-width="2.4" marker-end="url(#mar)"/><text x="${ex + 6}" y="${ey - 6}" fill="var(--g2)">P</text>`; }
  return `<svg class="mfig" viewBox="0 0 ${W} ${H}"><defs><marker id="mar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--g2)"/></marker></defs>${g}</svg>`;
}

$('#mtabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; cur.top = b.dataset.t; renderForm(); });
$('#mitems').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; cur.item[cur.top] = b.dataset.i; renderForm(); });
let tm;
$('#mform').addEventListener('input', e => { if (e.target.id === 'mex') return; clearTimeout(tm); tm = setTimeout(solve, 120); });
$('#mform').addEventListener('change', e => {
  if (e.target.id === 'mex'){ const it = item(), k = e.target.value; if (k === '') return; const old = read(); cur.vals[it.id] = Object.assign({}, it.ex[k][1]); renderForm(); EC.toast('Example loaded', 'Undo', () => { if (item() !== it) return; cur.vals[it.id] = old; renderForm(); }); return; }
  solve();
});
EC.mech = {show: () => {}, P, solveWith: (top, id, vals) => { cur.top = top; cur.item[top] = id; cur.vals[id] = vals; renderForm(); return $('#msum').textContent; }};
renderForm();
})();
