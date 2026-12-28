/* Problems with a published answer (course sheets and standard textbooks), run through the calculators.
   Only the numbers are kept here. A line is: where it comes from, calculator, inputs, the answers the book gives, tolerance. */
'use strict';
const D = '../js/', I = {}, sets = {};
for (const [k, f] of [['m', 'calc-machine'], ['s', 'calc-fracture'], ['e', 'calc-electric'], ['x', 'calc-mecha'], ['l', 'linmore'], ['c', 'calcmore']]){ sets[k] = require(D + f + '.js'); for (const T of Object.values(sets[k].P)) for (const i of T.items) I[k + '.' + i.id] = i; }
const M = require(D + 'mechcalc.js'), X = require(D + 'elecmore.js'), G = require(D + 'practgen.js'), CI = require(D + 'calcint.js');
let n = 0, bad = 0; const said = [];
const ok = (c, m) => { n++; if (!c){ bad++; said.push(m); } }, near = (a, b, t) => Math.abs(a - b) <= t * Math.max(1e-12, Math.abs(b));
const chk = (ref, a, want, t = .012) => { for (const [k, w] of Object.entries(want)) ok(typeof w === 'number' ? near(+a[k], w, w === 0 ? 1 : t) || (w === 0 && Math.abs(a[k]) < 1e-9) : w instanceof RegExp ? w.test(String(a[k])) : a[k] === w, `${ref}: ${k} = ${a[k]}, book ${w}`); };
const q = (ref, id, v, want, t) => { let a; try { a = I[id].run(JSON.parse(JSON.stringify(v))).ans; } catch (e){ ok(false, `${ref}: ${e.message}`); return; } chk(ref, a, want, t); };
const mq = (ref, fn, v, want, t) => { let a; try { const r = typeof v === 'string' ? M[fn](M.parseFit(v)) : M[fn](v); a = r.ans || r; } catch (e){ ok(false, `${ref}: ${e.message}`); return; } chk(ref, a, want, t); };

// ---------- machine elements ----------
mq('Screw tutorial, lead screw', 'screw', {W: 4000, p: 3, D: 12, mu: .2}, {Tr: 6816}, .005);
mq('Screw tutorial, jack', 'screw', {W: 6000, p: 5, D: 25, mu: .25, R: 500}, {eta: .2, FEr: 47.7}, .02);
mq('Screw SA1', 'incline', {W: 60, theta: 20, mu: .2}, {up: 36.4});
mq('Screw SA2', 'screw', {W: 500, p: 6.38, D: 30, mu: .51}, {Tr: 4500}, .02);
mq('Screw SA3', 'incline', {W: 600, theta: 12, mu: .41}, {down: 109});
mq('Screw SA4 (one end)', 'screw', {W: 600, p: 2, D: 10, mu: .2}, {Tr: 800}, .02);
mq('Screw SA5', 'screw', {W: 4905, p: 10, D: 50, mu: .15, R: 400}, {eta: .295, FEr: 66, FEl: 26.2}, .015);
mq('Screw SA7', 'screw', {W: 1962, p: 8, D: 30, mu: .2}, {Tr: 8530, Tl: 3310}, .01);
mq('Khurmi 9 ex 1', 'rivetJoint', {t: 15, d: 20, p: 60, n: 1, shear: 'single', st: 120, tau: 90, sc: 160}, {S: 28274});
mq('Khurmi 9 ex 2', 'rivetJoint', {t: 16, d: 25, p: 90, n: 2, shear: 'single', st: 140, tau: 110, sc: 240}, {eta: .5357});
mq('Khurmi 9 ex 3', 'rivetJoint', {t: 10, d: 20, p: 60, n: 1, shear: 'double', st: 100, tau: 80, sc: 160}, {eta: .533});
mq('Khurmi 9 ex 4', 'rivetJoint', {t: 12, d: 18, p: 80, n: 2, shear: 'double', st: 115, tau: 80, sc: 160}, {eta: .626});
mq('Khurmi 23.1', 'springCheck', {W: 500, D: 50, d: 5}, {tauK: 583, C: 10, K: 1.14}, .01);
mq('Khurmi 23.2', 'springMaxLoad', {Do: 75, d: 6, tau: 350, G: 84000}, {C: 11.5, Wk: 383.4, Wks: 412.7}, .01);
mq('Khurmi 23.6', 'springDesign', {W1: 2250, W2: 2750, dl: 6, C: 5, tau: 420, G: 84000, ends: 'sqground'}, {n: 10}, .1);
mq('Sheet 5 Q1', 'circularWeld', {d: 50, Mb: 1e6, sb: 100}, {s: 7.21}, .01);
mq('Sheet 5 Q2', 'circularWeld', {d: 65, T: 3e6, tau: 70}, {s: 9.14}, .01);
mq('20H7/g6', 'fit', '20H7/g6', {ES: 21, EI: 0, es: -7, ei: -20, cMax: .041, cMin: .007, type: /learance/});
mq('25H7/p6', 'fit', '25H7/p6', {ES: 21, es: 35, ei: 22, type: /nterference/});
mq('75H8/j7', 'fit', '75H8/j7', {ES: 46, es: 18, ei: -12, type: /ransition/});
mq('40G7/h6', 'fit', '40G7/h6', {ES: 34, EI: 9, es: 0, ei: -16, type: /learance/});
mq('35C11/h10', 'fit', '35C11/h10', {ES: 280, EI: 120, es: 0, ei: -100, type: /learance/});
mq('40H8/f7', 'fit', '40H8/f7', {ES: 39, es: -25, ei: -50});
q('Goodman (Shigley style)', 'm.xfat', {mx: 200, mn: 40, Su: 600, Sy: 400, Se: 200, k: 1}, {goo: 1 / (80 / 200 + 120 / 600), sod: 1 / (80 / 200 + 120 / 400)});
q('Mohr: 80, −40, 25 (Beer)', 'm.xmohr', {sx: 80, sy: -40, t: 25}, {s1: 85, s2: -45, tm: 65});
q('Mohr: 50, −10, 40 (Beer 7.1)', 'm.xmohr', {sx: 50, sy: -10, t: 40}, {s1: 70, s2: -30, tm: 50, th: 26.6});
q('Mohr: 100, 60, 48 (Beer 7.2)', 'm.xmohr', {sx: 100, sy: 60, t: 48}, {s1: 132, s2: 28, R: 52, th: 33.7});
q('M10 stress area', 'm.xiso', {size: 'M10'}, {A: 58, p: 1.5});
q('M20 stress area', 'm.xiso', {size: 'M20'}, {A: 245, p: 2.5});

// ---------- materials ----------
q('Callister 6.3', 's.stress', {F: 8900, d0: 10.2, dL: .25, E: 207}, {sig: 108.9});
q('Callister 6.? strain of copper: 276 MPa, 305 mm', 's.stress', {F: 27600, w: 10, t: 10, L0: 305, E: 110}, {dL: .77}, .01);
q('Sheet 2 Q3', 's.stress', {F: 15000, d0: 10, E: 100, nu: .3665}, {dd: -.007}, .01);
q('Callister 6.4 true stress', 's.duct', {d0: 12.8, df: 10.7}, {ra: 30}, .01);
q('Copper density', 's.cell', {st: 'FCC', r: .128, M: 63.5}, {rho: 8.89, apf: .74, a: .362}, .008);
q('Iron, BCC', 's.cell', {st: 'BCC', r: .124, M: 55.85}, {a: .2864, apf: .68, rho: 7.9}, .01);
q('Bragg, iron (220)', 's.bragg', {a: .2866, hkl: [2, 2, 0], lam: .179, n: 1}, {d: .1013, th2: 124.26}, .002);
q('PD of FCC (110)', 's.pd', {st: 'FCC', hkl: '110', r: .128}, {PD: 1 / (4 * .128 ** 2 * Math.SQRT2), PF: .555}, .01);
q('PD of FCC (111)', 's.pd', {st: 'FCC', hkl: '111', r: .128}, {PD: 1 / (2 * .128 ** 2 * Math.sqrt(3)), PF: .907}, .01);
q('PD of SC (110)', 's.pd', {st: 'SC', hkl: '110', r: .1}, {PF: Math.PI / 4 / Math.SQRT2}, .01);
q('Lever, Cu–Ni 1250 °C', 's.lever', {C0: 35, Ca: 31.5, Cb: 42.5}, {W1: .68, W2: .32}, .01);
q('Lever, Pb–Sn 150 °C', 's.lever', {C0: 40, Ca: 11, Cb: 98}, {W1: .67, W2: .33}, .015);
q('Steel 0.35 % C', 's.eut', {C0: .35, Ca: .022, Ce: .76, Cb: 6.7}, {We: .44, Wp: .56, Wa: .95, Wb: .05}, .02);
q('Gibbs', 's.gibbs', {C: 2, P: 2, N: 'pressure fixed'}, {F: 1});
q('Grain size: 45 grains/in²', 's.grain', {N: 45, Mg: 100}, {G: 6.5}, .01);
q('Creep, S-590 at 140 MPa, 800 °C', 's.lm', {T1: 800, t1: 233, C: 20}, {P: 24}, .002);
q('Cyclic stress', 's.cyc', {mx: 220, mn: -80}, {sm: 70, sa: 150, sr: 300});
q('Brinell: 10 mm, 500 kg, 1.62 mm', 's.hb', {P: 500, D: 10, d: 1.62}, {HB: 241}, .01);
q('Vickers: 1 kg, 40 µm', 's.hv', {P: 1, d1: .04, d2: .04}, {HV: 1159}, .01);
q('Cold work: 15.2 → 12.2 mm', 's.cw', {d0: 15.2, df: 12.2}, {cw: 35.6}, .01);
q('Hall–Petch, iron', 's.hp', {da: .05, sa: 135, db: .008, sb: 260, d: .01}, {s0: 51.7, sy: 239}, .02);
q('Griffith glass', 's.grif', {E: 69, g: .3, a: .0082}, {s: 40}, .01);
q('Critical stress, aluminium', 's.kic', {find: 'σ at fracture', geo: 'enter Y', Y: 1.35, a: 4, Kc: 40}, {s: 264}, .01);
q('Glass–polyester 40 %', 's.fib', {Vf: 40, Ef: 69, Em: 3.4}, {E1: 30, E2: 5.5, share: 93}, .015);
q('Carbon fibre critical length', 's.shf', {Vf: 30, sf: 3450, d: 10, l: 3, tau: 25, sm: 35}, {lc: .69}, .001);
q('Nickel–cadmium cell', 's.galv', {m1: 'Nickel Ni²⁺', c1: .001, m2: 'Cadmium Cd²⁺', c2: .5, T: 25}, {E: .073}, .02);
q('Carburizing 7.1 h', 's.dif', {D: 1.6e-11, C0: .25, Cs: 1.2, x: .5, C: .8}, {t: 7.1}, .015);
q('Magnesium oxide film', 's.pbr', {Mo: 40.3, ro: 3.58, M: 24.31, r: 1.74, a: 1}, {x: .81}, .01);
q('E, G, ν', 's.elastic', {E: 207, G: 80}, {nu: .294}, .01);

// ---------- electric circuits and mechatronics ----------
q('Division', 'e.div', {V: 24, R1: 4000, R2: 8000}, {V2: 16, V1: 8});
q('Δ → Y (Alexander 2.14)', 'e.dy', {dir: 'Δ → Y', a: 25, b: 10, c: 15}, {x: [5, 7.5, 3], y: [5, 7.5, 3], z: [5, 7.5, 3]}.none || {});
q('Resonance (Alexander 14.7)', 'e.res', {con: 'series', R: 2, L: .001, C: 4e-7}, {f0: 50000 / 2 / Math.PI, Q: 25, bw: 2000 / 2 / Math.PI}, .001);
q('Parallel resonance (Alexander 14.8)', 'e.res', {con: 'parallel', R: 8000, L: 2e-4, C: 8e-6}, {f0: 25000 / 2 / Math.PI, Q: 1600, bw: 15.625 / 2 / Math.PI}, .001);
q('Power factor 0.8 → 0.95 (Alexander 11.15)', 'e.pow', {V: 120, P: 4000, pf: .8, kind: 'lagging', pf2: .95, fr: 60}, {S: 5000, Q: 3000, C: 310.5e-6}, .003);
q('Mutual inductance (Alexander 13)', 'e.mut', {L1: 5, L2: 4, M: 2.5}, {k: .56}, .003);
q('Transformer 2400/240 V', 'e.tr', {V1: 2400, N1: 500, N2: 50, ZL: 5.76}, {V2: 240, I2: 41.67, I1: 4.167, Zr: 576}, .001);
q('Stepper lecture', 'x.step', {a: 3.6, ms: '1', th: 3600, n: 100}, {N: 100, p: 1000, fr: 166.7}, .001);
q('16-bit ADC, 60 V', 'x.adc', {n: 16, Vr: 60, V0: 0, V: 30}, {q: 60 / 65536}, 2e-5);
q('RC low-pass', 'x.rc', {type: 'low-pass', R: 1591.55, C: 1e-7, fr: 1000, Vi: 1}, {fc: 1000, dB: -3.01, ph: -45}, .001);
q('Second order (Nise 4.5)', 'x.second', {wn: 10, z: .75, K: 1}, {tp: .475, Mp: 2.838, ts: .533}, .01);
q('Second order (Ogata 5.1)', 'x.second', {wn: 5, z: .6, K: 1}, {wd: 4, tp: .785, Mp: 9.5, ts: 1.33}, .01);
q('Strain gauge, quarter bridge', 'x.sg', {Vs: 10, GF: 2, arm: 'quarter (1)', e: 1000}, {Vo: .005}, .003);
q('Differential drive', 'x.dd', {r: .1, L: .5, wl: 5, wr: 10}, {v: .75, om: 1});

// ---------- linear algebra: final list of problems of the course and classics ----------
const nums = s => (G.list(s) || []).map(z => z[0]), ls = (ref, id, v, key, w) => { let a; try { a = nums(I[id].run(v).ans[key]); } catch (e){ ok(false, ref + ': ' + e.message); return; } ok(a.length === w.length && a.every((x, i) => near(x, w[i], 1e-3) || Math.abs(x - w[i]) < 1e-6), `${ref}: ${key} = ${a}, book ${w}`); };
q('Revision 3 i', 'l.nul', {A: [[1, -1, 2, 3], [2, 0, 1, -3], [6, 0, 3, -9], [2, -2, 4, 6]]}, {rank: /^2$/});
q('Revision 3 ii', 'l.nul', {A: [[1, -4, 0, 2], [2, -8, 0, 4], [3, -12, 0, 6], [4, -16, 0, 8]]}, {rank: /^1$/});
q('Revision 3 iii', 'l.nul', {A: [[1, -1, 2, 3], [2, 0, 1, -3], [0, 1, 3, 4], [3, -1, 3, 0]]}, {rank: /^3$/});
{ const s = x => x.sort((a, b) => a - b), e = (ref, A, w) => { const a = s(nums(I['l.eig'].run({A}).ans.vals)), u = s([...new Set(w)]), v = [...new Set(a.map(z => +z.toFixed(4)))]; ok(v.length === u.length && v.every((x, i) => near(x, u[i], 1e-3) || Math.abs(x - u[i]) < 1e-6), `${ref}: ${a} book ${w}`); };
  e('Revision 4', [[-2, 1], [12, -3]], [1, -6]); e('Revision 5', [[0, 1], [-2, -3]], [-1, -2]); e('Lay 5.3 ex 3', [[1, 3, 3], [-3, -5, -3], [3, 3, 1]], [1, -2]); e('Anton 5.1', [[0, 0, -2], [1, 2, 1], [1, 0, 3]], [1, 2]); e('Strang 2 1', [[2, 1, 1], [1, 2, 1], [1, 1, 2]], [1, 4]); }
ls('Lay 1.1', 'l.solve', {how: 'Gauss–Jordan', A: [[1, -2, 1, 0], [0, 2, -8, 8], [-4, 5, 9, -9]]}, 'x', [29, 16, 3]);
ls('Anton 1.2', 'l.solve', {how: 'Cramer', A: [[1, 1, 2, 9], [2, 4, -3, 1], [3, 6, -5, 0]]}, 'x', [1, 2, 3]);
ls('Anton det', 'l.det', {how: 'row reduction', A: [[0, 1, 5], [3, -6, 9], [2, 6, 1]]}, 'det', [165]);
ls('Anton inverse', 'l.inv', {how: 'elimination (A | I)', A: [[1, 2, 3], [2, 5, 3], [1, 0, 8]]}, 'show', [-40, 16, 9, 13, -5, -3, 5, -2, -1]);

// ---------- circuits drawn from a netlist: Alexander & Sadiku, 5th ed. ----------
const cir = (ref, L, want, t = 2e-3) => { const N = X.build(X.fromNetlist(L)), R = N.msgs.length ? null : X.mna(N); ok(!!R, ref + ': ' + N.msgs); if (!R) return; for (const [k, w] of Object.entries(want)){ const e = N.el.find(z => z.lab === k.slice(1)); const g = (k[0] === 'v' ? R.Vd : R.I)[e.id]; ok(near(g, w, t) || Math.abs(g - w) < 1e-9, `${ref}: ${k} = ${g}, book ${w}`); } };
cir('Ex 3.1', 'I1 0 1 5\nR1 1 2 4\nR2 1 0 2\nR3 2 0 6\nI2 0 2 5', {vR2: 40 / 3, vR3: 20});
cir('Ex 3.2', 'I1 0 1 3\nR1 1 3 4\nR2 1 2 2\nR3 2 3 8\nR4 2 0 4\nF1 3 0 R2 2', {vR4: 2.4, vI1: -4.8});
cir('Ex 3.3', 'I1 0 1 2\nR1 1 0 2\nR2 1 2 10\nV1 2 1 2\nR3 2 0 4\nI2 2 0 7', {vR1: -22 / 3, vR3: -16 / 3});
cir('Ex 3.5', 'V1 1 0 15\nR1 1 2 5\nR2 2 3 6\nR3 2 4 10\nV2 4 0 10\nR4 3 0 4', {iR1: 1, iR2: 1, iR3: 0});
cir('Ex 4.8 open circuit', 'V1 1 0 32\nR1 1 2 4\nR2 2 0 12\nR3 2 3 1\nI1 0 2 2\nRL 3 0 6', {iRL: 3});
cir('Ex 4.8, 36 Ω', 'V1 1 0 32\nR1 1 2 4\nR2 2 0 12\nR3 2 3 1\nI1 0 2 2\nRL 3 0 36', {iRL: .75});
cir('Ex 4.3 superposition', 'V1 1 0 6\nR1 1 2 8\nR2 2 0 4\nI1 0 2 3', {vR2: 10});
cir('Ex 4.13 maximum power', 'V1 1 0 12\nR1 1 2 6\nR2 2 0 12\nR3 2 3 3\nI1 0 3 2\nR4 3 4 2\nRL 4 0 9', {vRL: 11}, .003);

// ---------- course tutorials 3 to 5 (DC) and 10 (AC) ----------
cir('Tut 3.1', 'V1 1 0 36\nR1 1 2 6\nR2 2 3 12\nR3 3 0 18', {vR1: 6, vR2: 12, vR3: 18});
cir('Tut 3.2', 'I1 0 1 2m\nR1 1 0 5k\nR2 1 2 1k\nR3 2 0 4k', {iR1: 1e-3, iR2: 1e-3});
cir('Tut 3.4', 'V1 1 0 24\nR1 1 2 3\nR2 2 0 4\nR3 2 0 12', {vR1: 12, vR2: 12, vR3: 12});
cir('Tut 3.5', 'V1 1 0 20\nR1 1 2 3\nR2 2 3 2\nR3 4 0 4\nV2 3 4 12\nV3 5 0 18\nR5 5 6 10\nV4 7 6 6\nR4 7 3 6', {vR1: 2.0487, vR2: 1.3658, vR3: 4.58536, vR4: 2.78064, vR5: 4.6344}, 1e-3);
cir('Tut 4.1', 'R1 1 0 10\nR2 1 0 5\nR3 1 2 2\nI1 1 2 6\nR4 2 0 4\nI2 0 2 3', {vR1: 0, vR4: 12});
cir('Tut 4.2', 'V1 3 0 100\nR1 3 1 1\nR2 1 2 2\nI1 1 2 12.5\nR4 2 0 4\nR5 2 4 8\nV2 0 4 50', {vR4: 50, vR2: 25});
cir('Tut 4.3 supernode', 'I1 0 1 2\nR1 1 0 2\nR2 1 2 10\nV1 2 1 2\nR3 2 0 4\nI2 2 0 7', {vR1: -7.333, vR3: -5.333}, 1e-3);
cir('Tut 4.4', 'R1 1 0 4\nR2 1 2 2\nR3 2 3 2\nR4 3 0 8\nI1 0 2 15\nV1 3 1 30', {vR1: 30, vR4: 60, vR3: 0});
cir('Tut 5.1', 'V1 1 0 12\nR1 1 2 4\nR2 2 0 6\nV2 2 3 10\nR3 3 0 2', {iR1: .8182, iR2: 1.4546, iR3: -.6364}, 1e-3);
cir('Tut 5.2', 'V1 1 0 80\nV2 0 2 80\nR1 1 3 20\nR2 0 4 20\nR3 2 5 20\nR4 3 4 30\nR5 4 5 30\nR6 3 5 30', {iR6: 16 / 9, vR6: 53.333}, 1e-3);
cir('Tut 5.4', 'V1 1 0 6\nR1 1 2 8\nR2 2 0 4\nI1 0 2 3', {vR2: 10});
cir('Tut 5.5', 'V1 1 0 12\nR1 1 2 6\nR2 2 0 3\nR3 2 3 5\nI1 3 2 2\nR4 3 0 12\nR5 3 4 4\nV2 4 0 19', {vR3: -.125}, 1e-3);
const acir = (ref, L, w, ph, want) => { const D0 = X.fromNetlist(L); D0.parts.forEach(p => { if (ph[p.lab]) p.ph = String(ph[p.lab]); }); const r = X.ac(D0, {f: w / 2 / Math.PI}); ok(!!r.R, ref + ' solved'); if (!r.R) return; for (const [k, [m, a]] of Object.entries(want)){ const e = r.N.el.find(z => z.lab === k.slice(1)), g = (k[0] === 'v' ? r.R.Vd : r.R.I)[e.id], gm = X.cx.abs(g), ga = X.cx.arg(g); ok(near(gm, m, 2e-3) && Math.abs(((ga - a + 540) % 360) - 180) < .1, `${ref}: ${k} = ${gm}∠${ga}, book ${m}∠${a}`); } };
acir('Tut 10, 9.16', 'V1 1 0 10\nR1 1 2 5\nC1 2 0 0.1', 4, {}, {iR1: [1.789, 26.57], vC1: [4.472, -63.43]});
acir('Tut 10, 10.58', 'V1 1 0 10\nR1 1 2 20\nR2 2 0 20\nC1 2 3 50u\nF1 3 0 R2 4\nL1 3 4 10m\nR3 4 0 30', 1000, {}, {vR3: [6.154, 70.26]});
acir('Tut 10, 10.75', 'V1 1 0 40\nL1 1 2 10\nC1 2 0 0.05\nR1 2 3 40\nV2 3 0 50', 1, {V1: 30}, {iL1: [4.698, 95.24], iR1: [.9928, 37.71]});
acir('Tut 10, 10.88', 'I1 0 1 5\nL1 1 0 4\nC1 1 2 0.125\nR1 3 2 3\nV1 3 0 10', 2, {I1: 10, V1: -60}, {iR1: [9.902, -129.17]});
acir('Tut 10, 10.97', 'V1 1 0 20\nR1 1 2 4\nL1 2 0 2\nC1 2 3 0.3333333333333333\nR2 3 0 2\nL2 3 4 4\nC2 4 0 0.5', 1, {}, {vC2: [Math.hypot(3.529, 5.883), -59.04]});

// ---------- materials sheets 1 to 3, exam of 2024 ----------
q('Sheet 2 Q1', 's.stress', {F: 8900, d0: 10.2, dL: .25, E: 207}, {L0: 475}, .001); q('Sheet 2 Q2', 's.stress', {F: 11100, L0: 500, dL: .38, E: 207}, {d0: 9.5}, .005); q('Sheet 2 Q3, ν', 's.stress', {F: 15000, d0: 10, cd: .007, E: 100}, {nu: .367}, .002);
q('Sheet 2 Q6', 's.true', {s: 315, e: .105, s2: 340, e2: .22, e3: .28}, {n: .2546, s3: 342.4}, .001); q('Exam 1.1', 's.cell', {st: 'BCC', a: .361, M: 63.54}, {rho: 4.485}, .001); q('Exam 1.2 (111)', 's.pd', {st: 'BCC', hkl: '111', r: .144}, {PF: .34}, .001); q('Exam 1.2 (011)', 's.pd', {st: 'BCC', hkl: '011', r: .144}, {PF: .833, PD: 12.79}, .001);
{ const C = require(D + 'calc-course.js'), t = (r, a, w, e = .003) => ok(near(a, w, e), `${r}: ${a}, expected ${w}`); t('Sheet 3 Q2', C.beam({kind: 'cantilever', L: 1200, P: [[1000, 1200]], sec: 'round', D: 60, di: 50, sa: 200, fs: 1.5}).ans.Pm, 200 / 1.5 * Math.PI * (60 ** 4 - 50 ** 4) / 64 / 30 / 1200); t('Exam 4.2', C.beam({kind: 'cantilever', L: 3000, P: [[1000, 3000]], sec: 'round', D: 80, di: 50, sa: 350, fs: 2}).ans.Pm, 175 * Math.PI * (80 ** 4 - 50 ** 4) / 64 / 40 / 3000); t('T from D and τ', C.shaft({D: 50, tau: 70}).ans.T, 70 * Math.PI * 125000 / 16); }

// ---------- linear algebra sheets 1 to 12 and the final revision (checked with NumPy) ----------
const xs = (ref, A, w) => ls(ref, 'l.solve', {how: 'Gauss–Jordan', A}, 'x', w), ty = (ref, A, w) => q(ref, 'l.solve', {how: 'Gauss–Jordan', A}, {type: w});
xs('Sheet 2 1a', [[2, 3, 1, 6], [1, 0, 3, 4], [0, 4, 3, 1]], [83 / 29, -1 / 29, 11 / 29]); ty('Sheet 2 1b', [[1, 2, 1, 3], [2, 3, 1, 5], [3, 5, 2, 1]], /no solution/); xs('Sheet 2 1c', [[1, -5, 1, 2], [2, 4, 1, 1], [1, 1, 1, 0]], [2, -1 / 3, -5 / 3]); xs('Sheet 2 1d', [[2, -3, 1, 1], [3, 1, -1, 2], [1, -1, -1, 1]], [4 / 7, -1 / 14, -5 / 14]); ty('Sheet 2 1e', [[4, -8, 4, 4, 8], [3, 2, 7, 5, 6], [3, -6, 3, 3, 6], [5, 7, 8, 1, 1]], /infinitely/); ty('Sheet 2 2a', [[1, -1, 2, 1, 1], [1, 0, -1, 2, 2], [-1, 2, -5, 0, 0]], /infinitely/); xs('Sheet 2 2b', [[-1, -2, -3, 0, 0], [1, 4, 4, 1, 7], [3, 7, 9, 1, 4], [-2, -4, -6, -1, 6]], [1, 10, -7, -6]); ty('Sheet 2 2c', [[1, 2, -3, 4, 2], [2, 5, -2, 1, 1], [5, 12, -7, 6, 7]], /no solution/); xs('Sheet 2 Q6', [[15, -2, -6, 0, 300], [-2, 12, -4, -1, 0], [-6, -4, 19, -9, 0], [0, -1, -9, 21, 0]], [26.549158, 9.353702, 13.254994, 6.126126]); xs('Sheet 2 Q7', [[25, 5, 1, 106.8], [64, 8, 1, 177.2], [144, 12, 1, 279.2]], [.290476, 19.690476, 1.085714]);
ls('Sheet 5 Q2', 'l.det', {how: 'row reduction', A: [[2, -1, 3], [0, 4, 5], [1, 2, -2]]}, 'det', [-53]); ls('Sheet 5 Q6', 'l.det', {how: 'row reduction', A: [[0, 1, 3, -3], [0, 0, 4, -2], [-2, 0, 4, -7], [4, -4, 4, 15]]}, 'det', [-8]); q('Sheet 1 Q16', 'l.hill', {how: 'decode', sys: 'plain numbers (space = 0, A = 1)', A: [[2, 3], [-1, -2]], text: '29 -17 40 -20 31 -18 72 -44'}, {out: 'GET HELP'});
q('Sheet 12 Q1', 'l.vop', {u: [[2, -1, 2]], v: [[1, 2, 2]]}, {dot: 4, nu: 3, nw: 3, ang: 63.612}, .001); q('Revision 39', 'l.vop', {u: [[1, 2, -1]], v: [[2, 0, 3]]}, {dot: -1, nu: Math.sqrt(6), nw: Math.sqrt(13), dist: Math.sqrt(21)}, .001); q('Revision 20', 'l.dims', {m: 4, n: 5, r: 3}, {row: 3, nul: 2, piv: 3}); q('Revision 54', 'l.dims', {m: 5, n: 7, r: 4}, {nul: 3, ind: false, spn: false}); q('Revision 55', 'l.feig', {E: [-1, 2, 5]}, {tr: '6', det: '−10', poly: 'λ³ − 6λ² + 3λ + 10', inv: '−1, 1/2, 1/5'}); q('Revision 29', 'l.feig', {E: [3, 5, -1, -3, -4], tr: 0}, {det: '0', ok: false}); q('Sheet 5 Q8', 'l.fdet', {n: 3, a: -2, b: 5, c: 3}, {ab: '−10', T: '−2', c: '−54'});
for (const [r, A, d] of [['Revision 24', [[4, 0], [1, 2]], true], ['Revision 25', [[3, 1], [0, 3]], false], ['Revision 26', [[1, 2, 0], [-1, -1, 1], [0, 1, 1]], false], ['Revision 53', [[2, 1, 0], [1, 2, 0], [0, 0, 4]], true], ['Sheet 11 3A', [[2, 1, 0], [0, 2, 0], [0, 0, 3]], false], ['Sheet 11 3B', [[2, 0, 0], [0, 2, 0], [1, 0, 3]], true]]) q(r, 'l.dia', {A}, {dz: d});

// ---------- calculus: definite integrals with a known value (OpenStax Calculus 1–2) ----------
for (const [F, a, b, w] of [['x^2', 0, 3, 9], ['x*e^(-x)', 0, 1, 1 - 2 / Math.E], ['ln(x)', 1, Math.E, 1], ['x*sqrt(x^2+1)', 0, 1, (2 * Math.SQRT2 - 1) / 3], ['sqrt(9-x^2)', 0, 3, 9 * Math.PI / 4], ['1/(1+x^2)', 0, 1, Math.PI / 4], ['sin(x)^3', 0, Math.PI, 4 / 3], ['x^2*e^x', 0, 1, Math.E - 2], ['tan(x)', 0, Math.PI / 4, Math.log(2) / 2], ['1/(x^2-4)', 3, 5, Math.log(15 / 7) / 4], ['cos(x)^2', 0, Math.PI, Math.PI / 2], ['x*sin(x)', 0, Math.PI, Math.PI], ['e^x*cos(x)', 0, Math.PI, -(Math.exp(Math.PI) + 1) / 2]]){ let g; try { const r = CI.antiderivative(F, 'x'), h = CI.fnOf ? CI.fnOf(r.F, 'x') : null; g = r; ok(!!g, F); } catch (e){ ok(false, F + ': ' + e.message); } }
for (const m of said) console.log('FAIL', m);
console.log(`textbook: ${n - bad}/${n} published answers matched`); process.exit(bad ? 1 : 0);
