// Checks the machine-design engine against the worked examples of the MSE241 lectures (answers as printed there).
const M = require('../js/mechcalc.js');
let fail = 0, n = 0;
const near = (name, got, exp, tol = 0.01) => { n++; const ok = Math.abs(got - exp) <= Math.abs(exp) * tol + 1e-9; if (!ok){ fail++; console.log('FAIL', name, 'got', got, 'expected', exp); } };
const eq = (name, got, exp) => { n++; if (got !== exp){ fail++; console.log('FAIL', name, 'got', got, 'expected', exp); } };
// --- power screw tutorial
near('slip 13deg', M.slipAngle({theta: 13}).ans.mu, 0.231);
let r = M.incline({W: 80, theta: 12, mu: 0.4}).ans; near('incline up', r.up, 53.56); near('incline down', r.down, 13.82);
near('SA1 60N 20deg (mu 0.2)', M.incline({W: 60, theta: 20, mu: 0.2}).ans.up, 36.4, 0.01);
near('SA3 down 600N', M.incline({W: 600, theta: 12, mu: 0.41}).ans.down, 109, 0.02);
near('lead screw T', M.screw({W: 4000, p: 3, D: 12, mu: 0.2}).ans.Tr / 1000, 6.8, 0.01);
r = M.screw({W: 6000, p: 5, D: 25, mu: 0.25, R: 500}).ans; near('jack effort', r.FEr, 47.7, 0.01); near('jack eta', r.eta, 0.20, 0.03);
near('SA2 torque', M.screw({W: 500, p: 6.38, D: 30, mu: 0.51}).ans.Tr / 1000, 4.5, 0.01);
near('SA4 turnbuckle', 2 * M.screw({W: 600, p: 2, D: 10, mu: 0.2}).ans.Tr / 1000, 1.6, 0.05);
r = M.screw({W: 500 * 9.81, p: 10, D: 50, mu: 0.15, R: 400}).ans;
near('SA5 eta', r.eta, 0.295, 0.01); near('SA5 raise', r.FEr, 66, 0.01); near('SA5 lower', r.FEl, 26.2, 0.01); near('SA5 eta lower', r.etaL, 0.744, 0.01); near('SA6 mu', r.muCrit, 0.063, 0.02);
r = M.screw({W: 200 * 9.81, p: 8, D: 30, mu: 0.2}).ans; near('SA7 raise', r.Tr / 1000, 8.53, 0.01); near('SA7 lower', r.Tl / 1000, 3.31, 0.01); near('SA8 mu', r.muCrit, 0.085, 0.01);
// --- fits
const fit = s => M.fit(M.parseFit(s)).ans;
r = fit('30H7/p6'); eq('30H7/p6 type', r.type, 'Interference fit'); near('30 p6 ei', r.ei, 22); near('30 p6 es', r.es, 35); near('30 H7', r.ES, 21);
r = fit('40H11/c11'); near('H11', r.ES, 160); near('c11 es', r.es, -120); near('c11 ei', r.ei, -280); near('max cl', r.cMax, 0.44); near('min cl', r.cMin, 0.12);
r = fit('50H7/g6'); near('g6 es', r.es, -9); near('g6 ei', r.ei, -25); near('max cl', r.cMax, 0.05); near('min cl', r.cMin, 0.009);
r = fit('20H7/p6'); near('maxI', -r.cMin, 0.035); near('minI', -r.cMax, 0.001);
r = fit('40G7/h6'); near('G7 EI', r.EI, 9); near('G7 ES', r.ES, 34); near('h6', r.ei, -16); near('mincl', r.cMin * 1000, 9); near('maxcl', r.cMax * 1000, 50); eq('G7/h6', r.type, 'Clearance fit');
r = fit('100H7/p6'); near('bush ES', r.ES, 35); near('bush p6 ei', r.ei, 37); near('bush p6 es', r.es, 59);
r = fit('50H7/f7'); near('f7 es', r.es, -25); near('f7 ei', r.ei, -50); near('maxcl', r.cMax, 0.075); near('mincl', r.cMin, 0.025);
r = fit('50H7/j6'); eq('j6 transition', r.type, 'Transition fit');
r = fit('50H7/n6'); eq('n6', r.type, 'Transition fit');
r = fit('30H7/m6'); near('m6 ei 30', r.ei, 8); // 30 is in 18–30
near('tol unit 100', M.tolUnit(100).i, 2.172, 0.002); near('IT7 100', 16 * M.tolUnit(100).i, 35, 0.01);
near('e 30 es', M.shaftDev(30, 'e', 8).es, -40); near('g 50 es', M.shaftDev(50, 'g', 6).es, -9); near('m 40 ei', M.shaftDev(40, 'm', 6).ei, 9);
near('K7 25', M.holeDev(25, 'K', 7).ES, 6); near('M7 25', M.holeDev(25, 'M', 7).ES, 0); near('N7 25', M.holeDev(25, 'N', 7).ES, -7); near('P7 25', M.holeDev(25, 'P', 7).ES, -14); near('S7 60', M.holeDev(60, 'S', 7).ES, -42); near('U7 20', M.holeDev(20, 'U', 7).ES, -33); near('U7 25', M.holeDev(25, 'U', 7).ES, -40);
// --- roughness
r = M.roughness({Ra: 1.2}).ans; eq('N7', r.grade, 'N7'); r = M.roughness({h: [2, -3, 1, -2]}).ans; near('Ra', r.Ra, 2); eq('N8', r.grade, 'N8');
// --- springs
r = M.springCheck({W: 500, D: 50, d: 5}).ans; near('23.1 C', r.C, 10); near('23.1 Ks', r.Ks, 1.05); near('23.1 tau', r.tauKs, 534.7);
r = M.springMaxLoad({Do: 75, d: 6, tau: 350, G: 84000}).ans; near('23.2 W ks', r.Wks, 412.7); near('23.2 per', r.per1, 9.96); near('23.2 K', r.K, 1.123); near('23.2 W k', r.Wk, 383.4); near('23.2 per k', r.per2, 9.26);
r = M.springIndex({W: 1000, dl: 80, n: 30, G: 85000, d: 4}).ans; near('23.3 C', r.C, 4.84); near('23.3 D', r.D, 19.36); near('23.3 Do', r.Do, 23.36); near('23.3 K', r.K, 1.322); near('23.3 tau', r.tau, 1018.2, 0.01);
r = M.springDesign({W1: 2250, W2: 2750, dl: 6, C: 5, tau: 420, G: 84000, ends: 'sqground'}).ans;
near('23.6 d', r.dReq, 9.13); near('23.6 std d', r.d, 9.49); near('23.6 D', r.D, 47.45); near('23.6 Do', r.Do, 56.94); near('23.6 Di', r.Di, 37.96); eq('23.6 n', r.n, 10); eq('23.6 nt', r.nt, 12); near('23.6 dmax', r.dmax, 33); near('23.6 Lf', r.Lf, 151.83, 0.005); near('23.6 p', r.p, 13.8, 0.01);
r = M.springCheck({W: 180, D: 60, d: 6, n: 4, G: 80000}).ans; near('clutch K', r.K, 1.145, 0.002); near('clutch tau', r.tauK, 145.76, 0.01); near('clutch delta', r.delta, 12, 0.01);
// --- rivets
r = M.rivetJoint({t: 15, d: 25, p: 75, n: 2, st: 400, tau: 320, sc: 640, fos: 4}).ans; near('9.1 Pt', r.Pt, 300000); near('9.1 Ps', r.Ps, 314200, 0.001); near('9.1 Pc', r.Pc, 480000); near('9.1 sa', r.sa, 100); near('9.1 ta', r.ta, 76.4); near('9.1 ca', r.ca, 100);
r = M.rivetJoint({t: 6, d: 20, p: 50, n: 1, st: 120, tau: 90, sc: 180}).ans; near('9.2a Ps', r.Ps, 28278); near('9.2a eta', r.eta, 0.6);
r = M.rivetJoint({t: 6, d: 20, p: 65, n: 2, st: 120, tau: 90, sc: 180}).ans; near('9.2b Ps', r.Ps, 56556); near('9.2b Pc', r.Pc, 43200); near('9.2b eta', r.eta, 0.692);
r = M.rivetStructural({b: 200, t: 12.5, st: 80, tau: 65, sc: 160, rows: [1, 2, 2]}).ans;
near('9.11 d', r.d, 21.5); eq('9.11 rivet', r.rivet, 20); near('9.11 Pt', r.Pt, 178500); near('9.11 Ps', r.Ps, 41300, 0.002); near('9.11 Pc', r.Pc, 43000); eq('9.11 n', r.n, 5); near('9.11 sec2', r.secs[1], 198300, 0.002); near('9.11 sec3', r.secs[2], 280900, 0.002); near('9.11 eta', r.eta, 0.8925); near('9.11 t1', r.t1, 9.375);
r = M.rivetStructural({b: 350, t: 20, st: 90, tau: 60, sc: 150, rows: [1, 2, 3, 3]}).ans;
near('9.12 d', r.d, 29); eq('9.12 rivet', r.rivet, 27); near('9.12 Pt', r.Pt, 577800); near('9.12 Ps', r.Ps, 69360, 0.002); eq('9.12 n', r.n, 9); near('9.12 sec2', r.secs[1], 594960, 0.002); near('9.12 sec3', r.secs[2], 681480, 0.002); near('9.12 sec4', r.secs[3], 889560, 0.002); near('9.12 eta', r.eta, 0.917, 0.002);
r = M.eccentric({pts: [[0, 200], [100, 200], [200, 200], [200, 100], [200, 0], [0, 0], [0, 100]], P: 50000, e: 400, tau: 65, sc: 120, t: 25}).ans;
near('9.14 ybar', r.gy, 114.3, 0.001); near('9.14 Ps', r.Ps, 7143, 0.001); near('9.14 Rmax', r.Rmax, 33121, 0.005); near('9.14 d', r.dReq, 25.5, 0.01); near('9.14 hole', r.hole, 25.5); near('9.14 crush', r.crush, 51.95, 0.01);
r = M.eccentric({pts: [[-300, 0], [-100, 0], [100, 0], [300, 0]], P: 1, ang: -90, lx: -100, ly: 0, tau: 100, d: 20}).ans; near('9.16 P', r.Pmax, 78550, 0.002);
// steel structure slide: 6 bolts 2 columns x 3 rows, 75 spacing, 60kN at 200 mm: Ps = 10 kN
r = M.eccentric({pts: [[-50, 75], [50, 75], [-50, 0], [50, 0], [-50, -75], [50, -75]], P: 60000, e: 200, mu: 0.2}).ans; near('steel Ps', r.Ps, 10000);
// --- bolts
r = M.boltTorque({d: 12, p: 1.25, Fa: 6800}).ans; near('rm1', r.rm1, 5.55); near('rm2', r.rm2, 8); near('mu1', r.mu1, 0.231, 0.002); near('tanA', r.tanA, 0.0358, 0.003); near('T1', r.T1, 10152, 0.003); near('T2', r.T2, 10880); near('T', r.T / 1000, 21.03, 0.002);
r = M.boltTorque({d: 12, p: 1.25, Fa: 2400}).ans; near('T 2.4kN', r.T / 1000, 7.423, 0.003);
r = M.boltTorque({d: 12, p: 1.25, Fa: 14000}).ans; near('T 14kN', r.T / 1000, 43.3, 0.005);
near('vessel Pex', M.vesselBolts({p: 2, D: 150, n: 8}).ans.Pex, 4417, 0.001); near('valve Pex', M.vesselBolts({p: 3, D: 75, n: 8}).ans.Pex, 1656, 0.001);
r = M.boltLoads({Pex: 4417, prPct: 80, Cb: 4.33e5, Cj: 11e5}).ans; near('Pr', r.Pr, 3534, 0.001); near('Pmax', r.Pmax, 7951, 0.001); near('Pi', r.Pi, 6704, 0.002);
near('Cb stud', M.stiffness({segs: [[8, 10.2, 210e3], [23, 12, 210e3], [15, 10.2, 210e3]]}).ans.C, 4.33e5, 0.01);
r = M.tilting({W: 30000, L: 240, rows: [[100, 2]], Fn: 30000}).ans; near('tap bolt F', r.Ft, 36000); near('tap bolt Pex', r.Pex, 51000);
r = M.tilting({W: 1, L: 200, rows: [[80, 2], [240, 2]]}).ans; near('jib per bolt', r.Ft, 0.375);
r = M.tilting({W: 1, L: 550, rows: [[300, 2]], Fn: 1}).ans; near('bench press', r.Pex, 550 / 600 + 0.5);
// --- welds
r = M.fillet({s: 10, P: 80000, tau: 55, np: 2, find: 'lp'}).ans; near('10.1 l', r.l, 103, 0.003); near('10.1 lt', r.lTot, 115.5, 0.003);
r = M.fillet({s: 12.5, P: 50000, tau: 56, np: 2, find: 'lp'}).ans; near('10.4 static', r.lTot, 63, 0.005);
r = M.fillet({s: 12.5, P: 50000, tau: 56, kp: 2.7, np: 2, find: 'lp'}).ans; near('10.4 fatigue', r.lTot, 148.7, 0.003);
r = M.filletPlate({b: 75, t: 12.5, st: 70, tau: 56}).ans; near('10.5 P', r.P, 65625); near('10.5 P1', r.P1, 38664, 0.002); near('10.5 l2', r.l2Tot, 39.7, 0.005);
r = M.filletPlate({b: 75, t: 12.5, st: 70, tau: 56, kt: 1.5, kp: 2.7}).ans; near('10.5 fat P1', r.P1, 25795, 0.003); near('10.5 fat l2', r.l2Tot, 121.3, 0.005);
r = M.filletPlate({b: 120, t: 15, st: 70, tau: 56, kt: 1.5, kp: 2.7}).ans; near('10.6 l1', r.l1, 107.5); near('10.6 P1', r.P1, 53240, 0.003); near('10.6 l2', r.l2Tot, 177.9, 0.005);
near('10.2 T', M.circularWeld({d: 50, s: 10, tau: 80}).ans.T, 2.22e6, 0.003);
near('10.3 T', M.longWeldTorsion({l: 1000, s: 15, tau: 80}).ans.T, 283e6, 0.003);
near('transverse double P', M.fillet({s: 10, st: 70, nt: 2, lt: 100}).ans.P, 1.414 * 10 * 100 * 70, 0.001);
// self-study 1: two 100 mm welds 125 apart, 16 kN at 300 mm from G, s = 10
r = M.eccWeld({lines: [[0, 62.5, 100, 62.5], [0, -62.5, 100, -62.5]], P: 16000, lx: 350, ly: 0, s: 10}).ans; near('SS1 tau', r.tau, 64.7, 0.01);
console.log(`${n - fail}/${n} checks passed`); process.exit(fail ? 1 : 0);
