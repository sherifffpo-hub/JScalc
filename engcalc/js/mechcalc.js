/* Machine Element Design engine (MSE241): power screws, fits & tolerances, surface roughness, springs,
   riveted / bolted / welded joints. Pure functions: every solver returns {ans:{...}, steps:[[title, [lines...]]]}.
   Units: N, mm, MPa (= N/mm²), N·mm, degrees for angles. Works in the browser (EC.mechcalc) and in Node (tests). */
(function(root){
'use strict';
const M = {};
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const PI = Math.PI;
// number formatting: 4 significant figures, no trailing zeros, thin thousands separators off (exam style)
const f = (x, s = 4) => {
  if (x == null || Number.isNaN(x)) return '—';
  if (!isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  let t;
  if (a >= 1e7 || a < 1e-4) t = x.toExponential(s - 1).replace(/\.?0+e/, 'e').replace(/e([+-])(\d+)$/, (m, g, n) => '×10' + (g === '-' ? '⁻' : '') + [...n].map(d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join(''));
  else { const d = Math.max(0, s - 1 - Math.floor(Math.log10(a))); t = x.toFixed(Math.min(d, 6)); if (t.includes('.')) t = t.replace(/0+$/, '').replace(/\.$/, ''); }
  return t.replace(/^-/, '−');
};
M.f = f;
const ceilTo = (x, s) => Math.ceil(x / s - 1e-9) * s;
M.ceilTo = ceilTo;
const step = (t, ...l) => [t, l.flat()];
const has = x => typeof x === 'number' && isFinite(x);
const fail = m => { throw new Error(m); };

/* ======================= 1. POWER SCREWS / INCLINED PLANE ======================= */
// coefficient of friction from the angle at which a block just slides
M.slipAngle = ({theta}) => {
  const mu = Math.tan(rad(theta));
  return {ans: {mu}, steps: [step('Friction angle', `At the point of sliding the plane angle equals the friction angle φ = ${f(theta)}°`, `μ = tan φ = tan ${f(theta)}° = <b>${f(mu)}</b>`)]};
};
// horizontal force to push a block of weight W up / down a plane at theta
M.incline = ({W, theta, mu}) => {
  const phi = deg(Math.atan(mu));
  const up = W * Math.tan(rad(theta + phi)), down = W * Math.tan(rad(phi - theta));
  return {ans: {phi, up, down, selfLock: phi > theta},
    steps: [step('Friction angle', `φ = tan⁻¹ μ = tan⁻¹ ${f(mu)} = ${f(phi)}°`),
      step('Sliding up (horizontal force)', `F = W tan(θ + φ) = ${f(W)} × tan(${f(theta)}° + ${f(phi)}°) = <b>${f(up)} N</b>`),
      step('Sliding down (horizontal force)', `F = W tan(φ − θ) = ${f(W)} × tan(${f(phi)}° − ${f(theta)}°) = <b>${f(down)} N</b>`,
        down < 0 ? 'Negative ⇒ the block slides down on its own (θ > φ); this force is needed to hold it.' : 'Positive ⇒ the block will not slide down by itself (θ < φ).')]};
};
// square-thread power screw / screw jack / lead screw
M.screw = v0 => {
  // sloped thread sides press harder on each other: μ′ = μ / cos(half the thread angle)
  const half = /acme/i.test(v0.th || '') ? 14.5 : /trapez/i.test(v0.th || '') ? 15 : 0; if (!half) return screwSq(v0);
  const m1 = v0.mu / Math.cos(rad(half)), r = screwSq({...v0, mu: m1}); r.steps.unshift(step('Effective friction of the sloped thread', `Half the thread angle: ${half}°`, `μ′ = μ / cos ${half}° = ${f(v0.mu)} / ${f(Math.cos(rad(half)))} = <b>${f(m1)}</b>, used as μ below`));
  if (r.ans.muCrit != null) r.ans.muCrit *= Math.cos(rad(half)); return r; };
const screwSq = ({W, p, D, mu, starts = 1, R = 0, muc = 0, Rc = 0}) => {
  // zero or missing values have no answer: refuse them instead of printing α = 90° and an efficiency of −3×10¹⁷ %
  if (!has(W) || !(W > 0)) fail('Enter the load W, greater than zero.');
  if (!has(p) || !(p > 0)) fail('The pitch p must be greater than zero.');
  if (!has(D) || !(D > 0)) fail('The mean diameter D must be greater than zero.');
  if (!has(mu) || mu < 0) fail('Enter the thread friction μ (0 or more).');
  if (!has(starts) || !(starts >= 1)) fail('The number of starts must be 1 or more.');
  if (has(R) && R < 0) fail('The handle radius R cannot be negative (leave it empty when there is no handle).');
  if (has(muc) && muc < 0) fail('The collar friction μc must be 0 or more.');
  if (has(muc) && muc > 0 && !(Rc > 0)) fail('Give the collar mean radius Rc with the collar friction μc.');
  const L = p * starts;
  const alpha = deg(Math.atan(L / (PI * D))), phi = deg(Math.atan(mu));
  const Fr = W * Math.tan(rad(alpha + phi)), Fl = W * Math.tan(rad(phi - alpha));
  const Tc = muc * W * Rc;
  const Tr = Fr * D / 2 + Tc, Tl = Fl * D / 2 + Tc;
  const eta = Math.tan(rad(alpha)) / Math.tan(rad(alpha + phi));
  const etaW = (W * L) / (2 * PI * Tr); // includes collar friction
  const etaL = Fl > 0 ? L / (PI * D * Math.tan(rad(phi - alpha))) : NaN;
  const out = {alpha, phi, L, Fr, Fl, Tr, Tl, eta: Tc ? etaW : eta, etaL, selfLock: phi > alpha, muCrit: L / (PI * D)};
  const st = [
    step('Lead and helix angle', starts > 1 ? `Lead L = n·p = ${starts} × ${f(p)} = ${f(L)} mm` : `Lead L = p = ${f(L)} mm (single start)`, `tan α = L / (π D) = ${f(L)} / (π × ${f(D)}) = ${f(L / (PI * D))}  ⇒  α = <b>${f(alpha)}°</b>`),
    step('Friction angle', `φ = tan⁻¹ μ = tan⁻¹ ${f(mu)} = <b>${f(phi)}°</b>`),
    step('Raising the load', `Force at the thread: F = W tan(α + φ) = ${f(W)} × tan(${f(alpha + phi)}°) = <b>${f(Fr)} N</b>`, `Torque: T = F × D/2 = ${f(Fr)} × ${f(D / 2)}${Tc ? ` + μc W Rc (${f(Tc)})` : ''} = <b>${f(Tr)} N·mm = ${f(Tr / 1000)} N·m</b>`),
    step('Lowering the load', `F = W tan(φ − α) = ${f(W)} × tan(${f(phi - alpha)}°) = <b>${f(Fl)} N</b>`, `T = F × D/2${Tc ? ' + Tc' : ''} = <b>${f(Tl)} N·mm = ${f(Tl / 1000)} N·m</b>`,
      Fl < 0 ? 'Negative ⇒ the screw is NOT self-locking: the load lowers by itself (overhauling).' : 'Positive ⇒ the screw is self-locking (φ > α): effort is needed to lower the load.'),
    step('Efficiency', Tc ? `η = W L / (2π T) = ${f(W)} × ${f(L)} / (2π × ${f(Tr)}) = <b>${f(etaW * 100)} %</b>` : `η = tan α / tan(α + φ) = ${f(Math.tan(rad(alpha)))} / ${f(Math.tan(rad(alpha + phi)))} = <b>${f(eta * 100)} %</b>`,
      Fl > 0 ? `When lowering: η = L / (π D tan(φ − α)) = <b>${f(etaL * 100)} %</b>` : '',
      `Self-locking needs φ > α, i.e. μ > tan α = <b>${f(out.muCrit)}</b> (μ for zero lowering effort).`)];
  if (R > 0){
    const FEr = Tr / R, FEl = Tl / R, VR = 2 * PI * R / L, MA = W / FEr;
    Object.assign(out, {FEr, FEl, VR, MA});
    st.push(step('Effort on the handle', `Raising: F_E = T / R = ${f(Tr)} / ${f(R)} = <b>${f(FEr)} N</b>`, `Lowering: F_E = ${f(Tl)} / ${f(R)} = <b>${f(FEl)} N</b>`,
      `Velocity ratio V.R. = 2πR / L = ${f(VR)}, force ratio F.R. = W / F_E = ${f(MA)}, η = F.R./V.R. = ${f(MA / VR * 100)} %`));
  }
  return {ans: out, steps: st};
};

/* ======================= 2. FITS & TOLERANCES (ISO 286) ======================= */
const STEPS = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500];
const IT = { // µm, ranges as STEPS (≤3, 3–6, … 400–500)
  '01': [0.3, 0.4, 0.4, 0.5, 0.6, 0.6, 0.8, 1, 1.2, 2, 2.5, 3, 4], '0': [0.5, 0.6, 0.6, 0.8, 1, 1, 1.2, 1.5, 2, 3, 4, 5, 6],
  1: [0.8, 1, 1, 1.2, 1.5, 1.5, 2, 2.5, 3.5, 4.5, 6, 7, 8], 2: [1.2, 1.5, 1.5, 2, 2.5, 2.5, 3, 4, 5, 7, 8, 9, 10],
  3: [2, 2.5, 2.5, 3, 4, 4, 5, 6, 8, 10, 12, 13, 15], 4: [3, 4, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20],
  5: [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25, 27], 6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40],
  7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63], 8: [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89, 97],
  9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155], 10: [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230, 250],
  11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400], 12: [100, 120, 150, 180, 210, 250, 300, 350, 400, 460, 520, 570, 630],
  13: [140, 180, 220, 270, 330, 390, 460, 540, 630, 720, 810, 890, 970], 14: [250, 300, 360, 430, 520, 620, 740, 870, 1000, 1150, 1300, 1400, 1550],
  15: [400, 480, 580, 700, 840, 1000, 1200, 1400, 1600, 1850, 2100, 2300, 2500], 16: [600, 750, 900, 1100, 1300, 1600, 1900, 2200, 2500, 2900, 3200, 3600, 4000]
};
const ITMUL = {5: 7, 6: 10, 7: 16, 8: 25, 9: 40, 10: 64, 11: 100, 12: 160, 13: 250, 14: 400, 15: 640, 16: 1000};
// fine sub-steps used by the fundamental deviations (upper bounds)
const FINE = [3, 6, 10, 14, 18, 24, 30, 40, 50, 65, 80, 100, 120, 140, 160, 180, 200, 225, 250, 280, 315, 355, 400, 450, 500];
// shaft fundamental deviations (µm) per FINE step. upper deviation es for a–h, lower deviation ei for j–u
const SH = {
  a: [-270, -270, -280, -290, -290, -300, -300, -310, -320, -340, -360, -380, -410, -460, -520, -580, -660, -740, -820, -920, -1050, -1200, -1350, -1500, -1650],
  b: [-140, -140, -150, -150, -150, -160, -160, -170, -180, -190, -200, -220, -240, -260, -280, -310, -340, -380, -420, -480, -540, -600, -680, -760, -840],
  c: [-60, -70, -80, -95, -95, -110, -110, -120, -130, -140, -150, -170, -180, -200, -210, -230, -240, -260, -280, -300, -330, -360, -400, -440, -480],
  d: [-20, -30, -40, -50, -50, -65, -65, -80, -80, -100, -100, -120, -120, -145, -145, -145, -170, -170, -170, -190, -190, -210, -210, -230, -230],
  e: [-14, -20, -25, -32, -32, -40, -40, -50, -50, -60, -60, -72, -72, -85, -85, -85, -100, -100, -100, -110, -110, -125, -125, -135, -135],
  f: [-6, -10, -13, -16, -16, -20, -20, -25, -25, -30, -30, -36, -36, -43, -43, -43, -50, -50, -50, -56, -56, -62, -62, -68, -68],
  g: [-2, -4, -5, -6, -6, -7, -7, -9, -9, -10, -10, -12, -12, -14, -14, -14, -15, -15, -15, -17, -17, -18, -18, -20, -20],
  h: new Array(25).fill(0),
  k: [0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 5, 5], // grades 4–7 (0 for ≤3 and >7)
  m: [2, 4, 6, 7, 7, 8, 8, 9, 9, 11, 11, 13, 13, 15, 15, 15, 17, 17, 17, 20, 20, 21, 21, 23, 23],
  n: [4, 8, 10, 12, 12, 15, 15, 17, 17, 20, 20, 23, 23, 27, 27, 27, 31, 31, 31, 34, 34, 37, 37, 40, 40],
  p: [6, 12, 15, 18, 18, 22, 22, 26, 26, 32, 32, 37, 37, 43, 43, 43, 50, 50, 50, 56, 56, 62, 62, 68, 68],
  r: [10, 15, 19, 23, 23, 28, 28, 34, 34, 41, 43, 51, 54, 63, 65, 68, 77, 80, 84, 94, 98, 108, 114, 126, 132],
  s: [14, 19, 23, 28, 28, 35, 35, 43, 43, 53, 59, 71, 79, 92, 100, 108, 122, 130, 140, 158, 170, 190, 208, 232, 252],
  t: [null, null, null, null, null, null, 41, 48, 54, 66, 75, 91, 104, 122, 134, 146, 166, 180, 196, 218, 240, 268, 294, 330, 360],
  u: [18, 23, 28, 33, 33, 41, 48, 60, 70, 87, 102, 124, 144, 170, 190, 210, 236, 258, 284, 315, 350, 390, 435, 490, 540]
};
// shaft j (ei) for grades 5–6 and 7, per coarse STEPS
const SJ = {5: [-2, -2, -2, -3, -4, -5, -7, -9, -11, -13, -16, -18, -20], 7: [-4, -4, -5, -6, -8, -10, -12, -15, -18, -21, -26, -28, -32]};
// hole J upper deviations ES for grades 6, 7, 8 per STEPS
const HJ = {6: [2, 5, 5, 6, 8, 10, 13, 16, 18, 22, 25, 29, 33], 7: [4, 6, 8, 10, 12, 14, 18, 22, 26, 30, 36, 39, 43], 8: [6, 10, 12, 15, 20, 24, 28, 34, 41, 47, 55, 60, 66]};
const idx = (arr, D) => { for (let i = 0; i < arr.length; i++) if (D <= arr[i]) return i; return -1; };
const rangeOf = D => { const i = idx(STEPS, D); return i < 0 ? null : {i, lo: i ? STEPS[i - 1] : 0, hi: STEPS[i]}; };
M.IT = (D, g) => { const r = rangeOf(D); if (!r || IT[g] == null) return NaN; return IT[g][r.i]; };
M.tolUnit = D => { const r = rangeOf(D); const Dm = Math.sqrt((r.lo || 1) * r.hi); return {Dm, i: 0.45 * Math.cbrt(Dm) + 0.001 * Dm, r}; };
// limits of a shaft: returns {es, ei} in µm
M.shaftDev = (D, L, g) => {
  const r = rangeOf(D), it = M.IT(D, g); if (!r || !isFinite(it)) throw new Error('Size must be 0–500 mm and grade 01–16');
  const fi = idx(FINE, D);
  if (L === 'js') return {es: it / 2, ei: -it / 2, fd: 'js: ±IT/2', it};
  if (L === 'j'){ const t = g <= 6 ? SJ[5] : g === 7 ? SJ[7] : null; if (!t) throw new Error('j is tabulated only for grades 5–7'); const ei = t[r.i]; return {ei, es: ei + it, fd: `ei = ${ei} µm (Table 15.2)`, it}; }
  if ('abcdefgh'.includes(L) && L.length === 1){ const es = SH[L][fi]; return {es, ei: es - it, fd: `es = ${es} µm (Table 15.2)`, it}; }
  if (SH[L]){
    let ei = SH[L][fi];
    if (L === 'k' && (g < 4 || g > 7)) ei = 0;
    if (ei == null) throw new Error(`${L} is not defined for this size`);
    return {ei, es: ei + it, fd: `ei = +${ei} µm (Table 15.2)`, it};
  }
  throw new Error(`Shaft letter "${L}" is not supported (use a–h, js, j, k, m, n, p, r, s, t, u)`);
};
M.holeDev = (D, L, g) => {
  const r = rangeOf(D), it = M.IT(D, g); if (!r || !isFinite(it)) throw new Error('Size must be 0–500 mm and grade 01–16');
  const l = L.toLowerCase(), fi = idx(FINE, D);
  if (l === 'js') return {ES: it / 2, EI: -it / 2, fd: 'JS: ±IT/2', it};
  if (l === 'j'){ const t = HJ[g]; if (!t) throw new Error('J is tabulated only for grades 6–8'); const ES = t[r.i]; return {ES, EI: ES - it, fd: `ES = +${ES} µm (table)`, it}; }
  if ('abcdefgh'.includes(l)){ const EI = -SH[l][fi]; return {EI, ES: EI + it, fd: `EI = −es(${l}) = ${EI} µm (general rule)`, it}; }
  // K, M, N and P…U: ES = −ei(shaft) (+Δ for small grades), Δ = IT(n) − IT(n−1)
  const delta = g >= 3 && D > 3 ? it - M.IT(D, g - 1) : 0;
  let ES, fd;
  if (l === 'k'){ const ei = SH.k[fi]; if (g <= 8){ ES = -ei + delta; fd = `ES = −ei(k) + Δ = ${-ei} + ${delta}`; } else { ES = 0; fd = 'ES = 0 (grade > 8)'; } }
  else if (l === 'm'){ const ei = SH.m[fi]; ES = -ei + (g <= 8 ? delta : 0); fd = `ES = −ei(m)${g <= 8 ? ' + Δ' : ''} = ${-ei}${g <= 8 ? ' + ' + delta : ''}`; }
  else if (l === 'n'){ const ei = SH.n[fi]; if (g <= 8){ ES = -ei + delta; fd = `ES = −ei(n) + Δ = ${-ei} + ${delta}`; } else { ES = 0; fd = 'ES = 0 (grade > 8)'; } }
  else if (SH[l]){ const ei = SH[l][fi]; if (ei == null) throw new Error(`${L} is not defined for this size`); ES = -ei + (g <= 7 ? delta : 0); fd = `ES = −ei(${l})${g <= 7 ? ' + Δ' : ''} = ${-ei}${g <= 7 ? ' + ' + delta : ''}`; }
  else throw new Error(`Hole letter "${L}" is not supported (use A–H, JS, J, K, M, N, P, R, S, T, U)`);
  return {ES, EI: ES - it, fd: fd + ` µm  (Δ = IT${g} − IT${g - 1})`, it};
};
M.parseFit = s => {
  const m = String(s).replace(/\s+/g, '').match(/^(?:Ø|ø|φ|Φ)?(\d+(?:\.\d+)?)([A-Z]{1,2})(\d{1,2})\/([a-z]{1,2})(\d{1,2})$/);
  if (!m) return null;
  return {D: +m[1], H: m[2], hg: +m[3], S: m[4], sg: +m[5]};
};
M.fit = ({D, H, hg, S, sg}) => {
  const h = M.holeDev(D, H, hg), s = M.shaftDev(D, S, sg), r = rangeOf(D), u = M.tolUnit(D);
  const Hmax = D + h.ES / 1000, Hmin = D + h.EI / 1000, Smax = D + s.es / 1000, Smin = D + s.ei / 1000;
  const cMax = Hmax - Smin, cMin = Hmin - Smax; // clearance (negative = interference)
  const type = cMin >= -1e-12 ? 'Clearance fit' : cMax <= 1e-12 ? 'Interference fit' : 'Transition fit';
  const um = x => (x > 0 ? '+' : x < 0 ? '−' : '') + f(Math.abs(x)) + ' µm';
  const mm = x => f(x, 7);
  const basis = H === 'H' ? 'Hole-basis system (H: EI = 0)' : S === 'h' ? 'Shaft-basis system (h: es = 0)' : 'Neither hole nor shaft basis';
  const steps = [
    step('Size step and tolerance unit', `${f(D)} mm lies in the step ${r.lo}–${r.hi} mm ⇒ D = √(${r.lo || 1} × ${r.hi}) = ${f(u.Dm)} mm`, `i = 0.45 ∛D + 0.001 D = 0.45 × ${f(Math.cbrt(u.Dm))} + ${f(0.001 * u.Dm)} = ${f(u.i)} µm`),
    step('Fundamental tolerances (IT)', `Hole IT${hg} = ${ITMUL[hg] ? ITMUL[hg] + 'i ≈ ' + f(ITMUL[hg] * u.i, 3) + ' µm → table ' : ''}<b>${h.it} µm</b>`, `Shaft IT${sg} = ${ITMUL[sg] ? ITMUL[sg] + 'i ≈ ' + f(ITMUL[sg] * u.i, 3) + ' µm → table ' : ''}<b>${s.it} µm</b>`),
    step(`Hole ${H}${hg}`, h.fd, `ES = <b>${um(h.ES)}</b>, EI = <b>${um(h.EI)}</b>`, `Max hole = ${f(D)} + (${f(h.ES / 1000, 4)}) = <b>${mm(Hmax)} mm</b>`, `Min hole = ${f(D)} + (${f(h.EI / 1000, 4)}) = <b>${mm(Hmin)} mm</b>`),
    step(`Shaft ${S}${sg}`, s.fd, `es = <b>${um(s.es)}</b>, ei = <b>${um(s.ei)}</b>`, `Max shaft = ${f(D)} + (${f(s.es / 1000, 4)}) = <b>${mm(Smax)} mm</b>`, `Min shaft = ${f(D)} + (${f(s.ei / 1000, 4)}) = <b>${mm(Smin)} mm</b>`),
    step('Fit', basis,
      cMax >= 0 ? `Max clearance = max hole − min shaft = ${mm(Hmax)} − ${mm(Smin)} = <b>${f(cMax * 1000)} µm = ${f(cMax, 4)} mm</b>` : `Min interference = min shaft − max hole = ${mm(Smin)} − ${mm(Hmax)} = <b>${f(-cMax * 1000)} µm</b>`,
      cMin >= 0 ? `Min clearance (allowance) = min hole − max shaft = ${mm(Hmin)} − ${mm(Smax)} = <b>${f(cMin * 1000)} µm = ${f(cMin, 4)} mm</b>` : `Max interference = max shaft − min hole = ${mm(Smax)} − ${mm(Hmin)} = <b>${f(-cMin * 1000)} µm = ${f(-cMin, 4)} mm</b>`,
      `⇒ <b>${type}</b>`)
  ];
  return {ans: {ES: h.ES, EI: h.EI, es: s.es, ei: s.ei, Hmax, Hmin, Smax, Smin, cMax, cMin, type, ITh: h.it, ITs: s.it, i: u.i}, steps};
};

/* ======================= 3. SURFACE ROUGHNESS ======================= */
const NGRADE = [[50, 'N12'], [25, 'N11'], [12.5, 'N10'], [6.3, 'N9'], [3.2, 'N8'], [1.6, 'N7'], [0.8, 'N6'], [0.4, 'N5'], [0.2, 'N4'], [0.1, 'N3'], [0.05, 'N2'], [0.025, 'N1']];
M.NGRADE = NGRADE;
M.PROCESS = [['Sand casting', 5, 50], ['Permanent mould casting', 0.8, 6.3], ['Die casting', 0.8, 3.2], ['High pressure casting', 0.32, 2], ['Hot rolling', 2.5, 50], ['Forging', 1.6, 28], ['Extrusion', 0.16, 5],
  ['Flame cutting, sawing & chipping', 6.3, 100], ['Radial cut-off sawing', 1, 6.3], ['Hand grinding', 6.3, 25], ['Disc grinding', 1.6, 25], ['Filing', 0.25, 25], ['Planing', 1.6, 50], ['Shaping', 1.6, 25],
  ['Drilling', 1.6, 20], ['Turning & milling', 0.32, 25], ['Boring', 0.4, 6.3], ['Reaming', 0.4, 3.2], ['Broaching', 0.4, 3.2], ['Hobbing', 0.4, 3.2], ['Surface grinding', 0.063, 5], ['Cylindrical grinding', 0.063, 5],
  ['Honing', 0.025, 0.4], ['Lapping', 0.012, 0.16], ['Polishing', 0.04, 0.16], ['Burnishing', 0.04, 0.8], ['Super finishing', 0.016, 0.32]];
const triangles = Ra => Ra > 25 ? '∼ (no machining)' : Ra > 6.3 ? '▽' : Ra > 1.6 ? '▽▽' : Ra > 0.2 ? '▽▽▽' : '▽▽▽▽';
M.roughness = ({h, Ra}) => {
  const steps = [];
  if (h && h.length){
    const s = h.reduce((a, b) => a + Math.abs(b), 0); Ra = s / h.length;
    steps.push(step('Mean roughness index', `Rₐ = (|h₁| + |h₂| + … + |hₙ|) / n = ${f(s)} / ${h.length} = <b>${f(Ra)} µm</b>`));
  }
  let g = NGRADE[0]; for (const q of NGRADE) if (q[0] >= Ra - 1e-9) g = q;
  const procs = M.PROCESS.filter(p => Ra >= p[1] - 1e-9 && Ra <= p[2] + 1e-9).map(p => p[0]);
  steps.push(step('Roughness grade (Table 16.2)', `The smallest standard value not below Rₐ = ${f(Ra)} µm is ${g[0]} µm ⇒ grade <b>${g[1]}</b>`, `Symbol: ${triangles(g[0])}`),
    step('Processes that can produce it (Table 16.1)', procs.length ? procs.join(', ') : 'none in the table'));
  return {ans: {Ra, grade: g[1], value: g[0], procs}, steps};
};

/* ======================= 4. HELICAL SPRINGS ======================= */
M.SWG = [['7/0', 12.7], ['6/0', 11.785], ['5/0', 10.973], ['4/0', 10.16], ['3/0', 9.49], ['2/0', 8.839], ['0', 8.229], ['1', 7.62], ['2', 7.01], ['3', 6.401], ['4', 5.893], ['5', 5.385], ['6', 4.877], ['7', 4.47], ['8', 4.064], ['9', 3.658], ['10', 3.251], ['11', 2.946], ['12', 2.642], ['13', 2.337], ['14', 2.032], ['15', 1.829], ['16', 1.626], ['17', 1.422], ['18', 1.219], ['19', 1.016], ['20', 0.914], ['21', 0.813], ['22', 0.711], ['23', 0.61], ['24', 0.559], ['25', 0.508], ['26', 0.457], ['27', 0.4166], ['28', 0.3759], ['29', 0.3454], ['30', 0.315], ['31', 0.2946], ['32', 0.2743], ['33', 0.254], ['34', 0.2337], ['35', 0.2134], ['36', 0.193], ['37', 0.1727], ['38', 0.1524], ['39', 0.1321], ['40', 0.1219], ['41', 0.1118], ['42', 0.1016], ['43', 0.0914], ['44', 0.0813], ['45', 0.0711]];
M.swgUp = d => { let b = null; for (const q of M.SWG) if (q[1] >= d - 1e-9 && (!b || q[1] < b[1])) b = q; return b; };
M.ENDS = {plain: ['Plain ends', n => n, (n, d) => (n + 1) * d], ground: ['Ground ends', n => n, (n, d) => n * d], squared: ['Squared ends', n => n + 2, (n, d) => (n + 3) * d], sqground: ['Squared and ground ends', n => n + 2, (n, d) => (n + 2) * d]};
const wahl = C => (4 * C - 1) / (4 * C - 4) + 0.615 / C;
M.wahl = wahl;
// analysis: given W, D (or Do), d, n, G → stresses, deflection, stiffness
M.springCheck = ({W, D, Do, d, n, G, tauAllow}) => {
  if (!D) D = Do - d;
  const C = D / d, Ks = 1 + 1 / (2 * C), K = wahl(C);
  const t0 = 8 * W * D / (PI * d ** 3), tKs = Ks * t0, tK = K * t0;
  const out = {C, Ks, K, tauKs: tKs, tauK: tK};
  const st = [step('Spring index', Do ? `D = D₀ − d = ${f(Do)} − ${f(d)} = ${f(D)} mm` : '', `C = D / d = ${f(D)} / ${f(d)} = <b>${f(C)}</b>`),
    step('Shear stress factors', `Direct shear only: Kₛ = 1 + 1/(2C) = 1 + 1/(2 × ${f(C)}) = <b>${f(Ks)}</b>`, 'Direct shear and curvature (Wahl):', `K = (4C − 1)/(4C − 4) + 0.615/C = (4 × ${f(C)} − 1)/(4 × ${f(C)} − 4) + 0.615/${f(C)} = <b>${f(K)}</b>`),
    step('Maximum shear stress', `8WD/(πd³) = 8 × ${f(W)} × ${f(D)} / (π × ${f(d)}³) = ${f(t0)} MPa`, `Neglecting curvature: τ = Kₛ × ${f(t0)} = ${f(Ks)} × ${f(t0)} = <b>${f(tKs)} MPa</b>`, `With Wahl's factor: τ = K × ${f(t0)} = ${f(K)} × ${f(t0)} = <b>${f(tK)} MPa</b>`,
      tauAllow ? (tK <= tauAllow ? `τ ≤ τ_allow = ${f(tauAllow)} MPa ⇒ <b>safe</b>` : `τ > τ_allow = ${f(tauAllow)} MPa ⇒ <b>not safe</b>`) : '')];
  if (G){
    const per = 8 * W * D ** 3 / (G * d ** 4), k = G * d ** 4 / (8 * D ** 3 * (n || 1));
    out.dPerTurn = per; out.k = k;
    if (n){ out.delta = per * n; }
    st.push(step('Deflection and stiffness', `δ = 8WD³n / (Gd⁴) = 8 × ${f(W)} × ${f(D)}³ × ${n ? f(n) : 'n'} / (${f(G)} × ${f(d)}⁴)`, `For one active turn: <b>${f(per)} mm</b>`, n ? `Total: δ = <b>${f(per * n)} mm</b>` : '', n ? `Stiffness k = W/δ = Gd⁴/(8D³n) = (${f(G)} × ${f(d)}⁴)/(8 × ${f(D)}³ × ${f(n)}) = <b>${f(k)} N/mm</b>` : ''));
  }
  return {ans: out, steps: st};
};
// maximum load from an allowable shear stress
M.springMaxLoad = ({D, Do, d, tau, G}) => {
  if (!D) D = Do - d;
  const C = D / d, Ks = 1 + 1 / (2 * C), K = wahl(C), base = 8 * D / (PI * d ** 3);
  const W1 = tau / (Ks * base), W2 = tau / (K * base);
  const out = {C, Ks, K, Wks: W1, Wk: W2};
  const st = [step('Spring index', Do ? `D = D₀ − d = ${f(Do)} − ${f(d)} = ${f(D)} mm` : '', `C = D/d = <b>${f(C)}</b>`),
    step('Neglecting curvature', `Kₛ = 1 + 1/(2C) = 1 + 1/(2 × ${f(C)}) = ${f(Ks)}`, 'τ = Kₛ × (8 W D)/(π d³)', `${f(tau)} = ${f(Ks)} × (8 × W × ${f(D)})/(π × ${f(d)}³)`, `${f(tau)} = ${f(Ks * base)} W  ⇒  W = <b>${f(W1)} N</b>`),
    step('Considering curvature (Wahl)', `K = (4C − 1)/(4C − 4) + 0.615/C = (4 × ${f(C)} − 1)/(4 × ${f(C)} − 4) + 0.615/${f(C)} = ${f(K)}`, 'τ = K × (8 W D)/(π d³)', `${f(tau)} = ${f(K)} × (8 × W × ${f(D)})/(π × ${f(d)}³)`, `${f(tau)} = ${f(K * base)} W  ⇒  W = <b>${f(W2)} N</b>`)];
  if (G){ out.per1 = 8 * W1 * D ** 3 / (G * d ** 4); out.per2 = 8 * W2 * D ** 3 / (G * d ** 4); st.push(step('Deflection per active turn', `δ/n = 8WD³/(Gd⁴)`, `With W = ${f(W1)} N: <b>${f(out.per1)} mm</b>`, `With W = ${f(W2)} N: <b>${f(out.per2)} mm</b>`)); }
  return {ans: out, steps: st};
};
// design for a load range (Khurmi 23.6): W1→W2 gives deflection dl; index C; allowable tau; ends
M.springDesign = ({W1 = 0, W2, dl, C, tau, G, ends = 'sqground', wahlK = false, std = true}) => {
  const st = [];
  const Kf = wahlK ? wahl(C) : 1;
  // τ = K·8 W C /(π d²)  (torsion: T = W D/2 = π/16 τ d³)
  const dReq = Math.sqrt(Kf * 8 * W2 * C / (PI * tau));
  st.push(step('1. Wire diameter', `Twisting moment T = W₂ × D/2 = ${f(W2)} × ${f(C)}d/2 = ${f(W2 * C / 2)} d`, `T = (π/16) τ d³${wahlK ? ' / K' : ''} ⇒ ${f(W2 * C / 2)} d = ${f(PI / 16 * tau / Kf)} d³ ${wahlK ? `(K = ${f(Kf)})` : ''}`, `d² = ${f(dReq ** 2)} ⇒ d = <b>${f(dReq)} mm</b>`));
  let d = dReq, swg = null;
  if (std){ swg = M.swgUp(dReq); if (swg){ d = swg[1]; st.push(step('Standard wire (Table 23.2)', `Next standard size: SWG ${swg[0]}, d = <b>${f(d)} mm</b>`)); } }
  const D = C * d, Do = D + d, Di = D - d;
  st.push(step('2. Coil diameters', `D = C d = ${f(C)} × ${f(d)} = <b>${f(D)} mm</b>`, `Outer: D₀ = D + d = ${f(D)} + ${f(d)} = <b>${f(Do)} mm</b>`, `Inner: Dᵢ = D − d = ${f(D)} − ${f(d)} = <b>${f(Di)} mm</b>`));
  const dW = W2 - W1, nExact = dl * G * d / (8 * dW * C ** 3), n = Math.ceil(nExact - 1e-9);
  const E = M.ENDS[ends], nt = E[1](n);
  st.push(step('3. Number of turns', 'δ = (8 W C³ n)/(G d)', `W = W₂ − W₁ = ${f(dW)} N`, `δ = ${f(dl)} mm`, `${f(dl)} = 8 × ${f(dW)} × ${f(C)}³ × n / (${f(G)} × ${f(d)}) = ${f(8 * dW * C ** 3 / (G * d))} n`, `n = ${f(dl)}/${f(8 * dW * C ** 3 / (G * d))} = ${f(nExact)}`, `say <b>${n}</b>`, `${E[0]}: total turns n′ = <b>${nt}</b>`));
  const dmax = dl / dW * W2, Ls = nt * d, Lf = Ls + dmax + 0.15 * dmax, p = Lf / (nt - 1);
  st.push(step('4. Free length', `Max compression δ_max = ${f(dl)}/${f(dW)} × ${f(W2)} = <b>${f(dmax)} mm</b>`, `Solid length n′d = ${nt} × ${f(d)} = ${f(Ls)} mm (${E[0]}: Table 23.3 gives ${f(E[2](n, d))} mm)`, `L_F = n′d + δ_max + 0.15 δ_max = ${f(Ls)} + ${f(dmax)} + ${f(0.15 * dmax)} = <b>${f(Lf)} mm</b>`),
    step('5. Pitch', `p = L_F / (n′ − 1) = ${f(Lf)} / ${nt - 1} = <b>${f(p)} mm</b>`));
  const K = wahl(C), tauK = K * 8 * W2 * D / (PI * d ** 3);
  st.push(step('Check', `Wahl factor K = ${f(K)}`, `τ = K × (8 W₂ D)/(π d³) = ${f(K)} × (8 × ${f(W2)} × ${f(D)})/(π × ${f(d)}³) = <b>${f(tauK)} MPa</b>`, tauK <= tau ? `This is below the allowable ${f(tau)} MPa.` : `The curvature raises it above ${f(tau)} MPa at the inner edge. For repeated loads, size d with the Wahl factor (tick the box).`));
  return {ans: {dReq, d, swg: swg && swg[0], D, Do, Di, n, nExact, nt, dmax, Ls, Lf, p, tauK}, steps: st};
};
// balance spring (Khurmi 23.3): given W, δ, n, G and assumed d → C, D, Do and stress
M.springIndex = ({W, dl, n, G, d}) => {
  const C3 = dl * G * d / (8 * W * n), C = Math.cbrt(C3), D = C * d, Do = D + d, K = wahl(C), tau = K * 8 * W * C / (PI * d * d);
  return {ans: {C, D, Do, K, tau}, steps: [
    step('Spring index from the deflection', `δ = 8 W C³ n / (G d) ⇒ C³ = δ G d / (8 W n) = ${f(dl)} × ${f(G)} × ${f(d)} / (8 × ${f(W)} × ${f(n)}) = ${f(C3)}`, `C = <b>${f(C)}</b>`),
    step('Diameters', `D = C d = ${f(C)} × ${f(d)} = <b>${f(D)} mm</b>`, `D₀ = D + d = <b>${f(Do)} mm</b>`),
    step('Maximum shear stress', `K = (4C − 1)/(4C − 4) + 0.615/C = ${f(K)}`, `τ = K × (8 W C)/(π d²) = ${f(K)} × (8 × ${f(W)} × ${f(C)})/(π × ${f(d)}²) = <b>${f(tau)} MPa</b>`)]};
};

/* ======================= 5. RIVETED JOINTS ======================= */
M.RIVET = [[13.5, 12], [15.5, 14], [17.5, 16], [19.5, 18], [21.5, 20], [23.5, 22], [25.5, 24], [29, 27], [32, 30], [35, 33], [38, 36], [41, 39], [44, 42], [50, 48]];
M.rivetStd = d => M.RIVET.find(r => r[0] >= d - 1e-9) || null;
// strength and efficiency of a joint, per pitch length
M.rivetJoint = ({t, d, p, n = 1, shear = 'single', st, tau, sc, fos}) => {
  const fac = shear === 'double' ? 2 : shear === 'double175' ? 1.75 : 1;
  const Pt = (p - d) * t * st, Ps = n * fac * PI / 4 * d * d * tau, Pc = n * d * t * sc, P = p * t * st;
  const S = Math.min(Pt, Ps, Pc), eta = S / P;
  const mode = S === Pt ? 'tearing of the plate' : S === Ps ? 'shearing of the rivets' : 'crushing';
  const fl = fac === 1 ? 'single shear' : fac === 2 ? 'double shear (2×)' : 'double shear (1.75× single)';
  const steps = [
    step('Tearing resistance of the plate (per pitch)', `P_t = (p − d) t σ_t = (${f(p)} − ${f(d)}) × ${f(t)} × ${f(st)} = <b>${f(Pt)} N</b>`),
    step('Shearing resistance of the rivets', `${n} rivet(s) per pitch in ${fl}`, `P_s = n × ${fac === 1 ? '' : fac + ' × '}(π/4) d² τ = ${n} × ${fac === 1 ? '' : fac + ' × '}π/4 × ${f(d)}² × ${f(tau)} = <b>${f(Ps)} N</b>`),
    step('Crushing resistance of the rivets', `P_c = n d t σ_c = ${n} × ${f(d)} × ${f(t)} × ${f(sc)} = <b>${f(Pc)} N</b>`),
    step('Strength and efficiency', `The smallest of the three is <b>${f(S)} N</b>, so the joint fails by ${mode}.`, `Strength of the solid plate P = p t σ_t = ${f(p)} × ${f(t)} × ${f(st)} = ${f(P)} N`, `η = ${f(S)} / ${f(P)} = <b>${f(eta * 100)} %</b>`)];
  const out = {Pt, Ps, Pc, S, P, eta, mode};
  if (fos){
    const L = S / fos, sa = L / ((p - d) * t), ta = L / (n * fac * PI / 4 * d * d), ca = L / (n * d * t);
    Object.assign(out, {safeLoad: L, sa, ta, ca});
    steps.push(step(`Actual stresses at the safe load (factor of safety ${f(fos)})`, `Safe load per pitch = ${f(S)} / ${f(fos)} = ${f(L)} N`, `σ_t = P/((p − d) t) = ${f(L)}/((${f(p)} − ${f(d)}) × ${f(t)}) = <b>${f(sa)} MPa</b>`, `τ = P/(n A) = ${f(L)}/(${n}${fac === 1 ? '' : ' × ' + fac} × (π/4) × ${f(d)}²) = <b>${f(ta)} MPa</b>`, `σ_c = P/(n d t) = ${f(L)}/(${n} × ${f(d)} × ${f(t)}) = <b>${f(ca)} MPa</b>`));
  }
  return {ans: out, steps};
};
// structural (Lozenge / diamond) double-strap butt joint design (Khurmi 9.11, 9.12)
M.rivetStructural = ({b, t, st, tau, sc, rows = [1, 2, 3], strap = 'double', fac = 1.75, P: load}) => {
  const dCalc = 6 * Math.sqrt(t), r = M.rivetStd(dCalc), d = r ? r[0] : dCalc;
  const wide = !(b > 0); if (wide){ if (!(load > 0)) throw new Error('Enter the plate width b, or the load P to find it.'); b = ceilTo(load / (t * st) + d, 10); }
  const Pt = (b - d) * t * st, Ps = fac * PI / 4 * d * d * tau, Pc = d * t * sc, R1 = Math.min(Ps, Pc);
  const nExact = Pt / R1, n = Math.ceil(nExact - 1e-9);
  const steps = [
    step('1. Diameter of rivet (Unwin)', `d = 6√t = 6√${f(t)} = ${f(dCalc)} mm`, r ? `Table 9.7: hole d = <b>${f(r[0])} mm</b>, rivet <b>${f(r[1])} mm</b>` : 'Larger than Table 9.7'),
    step('2. Number of rivets', `Max pull (outer row, one hole): P_t = (b − d) t σ_t = (${f(b)} − ${f(d)}) × ${f(t)} × ${f(st)} = <b>${f(Pt)} N</b>`,
      `Shearing of one rivet (double shear = ${fac} × single): P_s = ${fac} × π/4 × ${f(d)}² × ${f(tau)} = <b>${f(Ps)} N</b>`, `Crushing of one rivet: P_c = d t σ_c = ${f(d)} × ${f(t)} × ${f(sc)} = <b>${f(Pc)} N</b>`,
      `n = P_t / least(P_s, P_c) = ${f(Pt)} / ${f(R1)} = ${f(nExact)}, say <b>${n}</b>`)];
  if (wide) steps.splice(1, 0, step('Width of the plate from the load', 'The outer row has one hole: P = (b − d) t σ_t', 'b = P/(t σ_t) + d', `b = ${f(load)}/(${f(t)} × ${f(st)}) + ${f(d)} = ${f(load / (t * st) + d)} mm`, `say b = <b>${f(b)} mm</b>`));
  const t1 = (strap === 'double' ? 0.75 : 1.25) * t;
  steps.push(step('3. Thickness of butt straps', `t₁ = ${strap === 'double' ? '0.75' : '1.25'} t = <b>${f(t1)} mm</b>`));
  // efficiency along the rows (rows from the outside, rivets per row)
  const secs = []; let before = 0;
  rows.forEach((k, i) => { const v = (b - k * d) * t * st + before * R1; secs.push(v); before += k; });
  const total = rows.reduce((a, c) => a + c, 0), Pst = total * Ps, Pct = total * Pc, S = Math.min(...secs, Pst, Pct), P = b * t * st;
  const lines = rows.map((k, i) => `Section ${i + 1}-${i + 1} (${k} hole${k > 1 ? 's' : ''}): (b − ${k}d) t σ_t${i ? ` + strength of ${rows.slice(0, i).reduce((a, c) => a + c, 0)} rivet(s) in front` : ''} = <b>${f(secs[i])} N</b>`);
  steps.push(step(`4. Efficiency (rows ${rows.join('-')}, ${total} rivets)`, lines, `Shearing of all ${total} rivets = ${f(Pst)} N, crushing of all = ${f(Pct)} N`, `Strength of joint = least = <b>${f(S)} N</b>`, `Solid plate P = b t σ_t = ${f(P)} N ⇒ η = <b>${f(S / P * 100)} %</b>`,
    total !== n ? `⚠ The rows hold ${total} rivets but ${n} are needed.` : ''));
  const pitch = 3 * d + 5, m = 1.5 * d, rowd = 2.5 * d;
  steps.push(step('5. Pitch, margin, row spacing', `Pitch p = 3d + 5 = ${f(pitch)} mm, say <b>${ceilTo(pitch, 5)} mm</b>`, `Marginal pitch m = 1.5 d = ${f(m)} mm, say <b>${ceilTo(m, 5)} mm</b>`, `Distance between rows = 2.5 d = ${f(rowd)} mm, say <b>${ceilTo(rowd, 5)} mm</b>`));
  return {ans: {b, dCalc, d, rivet: r && r[1], Pt, Ps, Pc, n, t1, secs, S, P, eta: S / P, pitch, m, rowd}, steps};
};

/* ======================= eccentric fastener groups (rivets / bolts) ======================= */
// pts: [[x,y],...] fastener centres; load: magnitude P (N), angle (deg from +x, default −90 = down), point (lx, ly)
M.eccentric = ({pts, P, ang = -90, lx, ly, e, tau, sc, t, mu, d}) => {
  const n = pts.length; if (!n) throw new Error('Give the fastener positions');
  const gx = pts.reduce((s, q) => s + q[0], 0) / n, gy = pts.reduce((s, q) => s + q[1], 0) / n;
  const ux = Math.cos(rad(ang)), uy = Math.sin(rad(ang));
  // moment of the load about G (counter-clockwise +)
  let Mz;
  if (e != null && (lx == null || ly == null)) Mz = -P * e; // load to the right of G, downward ⇒ clockwise
  else Mz = (lx - gx) * P * uy - (ly - gy) * P * ux;
  const Ps = P / n;
  const r = pts.map(q => [q[0] - gx, q[1] - gy]), L2 = r.reduce((s, q) => s + q[0] ** 2 + q[1] ** 2, 0);
  const F = r.map(q => { const l = Math.hypot(q[0], q[1]); return {l, F: Math.abs(Mz) * l / L2}; });
  const R = r.map((q, i) => {
    const sx = -Mz * q[1] / L2, sy = Mz * q[0] / L2; // ω × r
    const rx = Ps * ux + sx, ry = Ps * uy + sy, mag = Math.hypot(rx, ry);
    const cos = F[i].F ? (sx * ux + sy * uy) / F[i].F : 1;
    return {i, mag, cos, l: F[i].l, F: F[i].F};
  });
  const worst = R.reduce((a, b) => b.mag > a.mag ? b : a);
  const lmax = Math.max(...F.map(q => q.l));
  const steps = [
    step('Centre of gravity of the group', `x̄ = Σx/n = (${pts.map(q => f(q[0])).join(' + ')})/${n} = <b>${f(gx)} mm</b>`, `ȳ = Σy/n = (${pts.map(q => f(q[1])).join(' + ')})/${n} = <b>${f(gy)} mm</b>`),
    step('Direct (primary) shear load', `P_s = P / n = ${f(P)} / ${n} = <b>${f(Ps)} N</b> (parallel to P)`),
    step('Turning moment', `M = P × e = ${f(P)} × ${f(Math.abs(Mz) / P)} = <b>${f(Math.abs(Mz))} N·mm</b> (${Mz < 0 ? 'clockwise' : 'anticlockwise'})${e == null ? `, e = ${f(Math.abs(Mz) / P)} mm` : ''}`,
      `Σ l² = ${r.map(q => f(q[0] ** 2 + q[1] ** 2, 5)).join(' + ')} = ${f(L2)} mm²`,
      `Secondary load F = M l / Σl² ⇒ farthest fastener (l = ${f(lmax)} mm): F₁ = <b>${f(Math.abs(Mz) * lmax / L2)} N</b>`),
    step('Resultant on each fastener', R.map(q => `#${q.i + 1}: l = ${f(q.l)}, F = ${f(q.F)}, cos θ = ${f(q.cos, 3)}, R = √(P_s² + F² + 2 P_s F cos θ) = ${q.i === worst.i ? '<b>' + f(q.mag) + ' N</b>' : f(q.mag) + ' N'}`),
      `Most heavily loaded: <b>#${worst.i + 1}, R_max = ${f(worst.mag)} N</b>`)];
  const out = {gx, gy, Ps, M: Mz, L2, R: R.map(q => q.mag), Rmax: worst.mag, worst: worst.i + 1};
  if (tau && !d){
    const dReq = Math.sqrt(4 * worst.mag / (PI * tau)), rs = M.rivetStd(dReq);
    out.dReq = dReq; out.hole = rs && rs[0]; out.rivet = rs && rs[1];
    steps.push(step('Size of the rivet', `R_max = (π/4) d² τ ⇒ d = √(4 × ${f(worst.mag)} / (π × ${f(tau)})) = <b>${f(dReq)} mm</b>`, rs ? `Table 9.7: hole <b>${rs[0]} mm</b>, rivet <b>${rs[1]} mm</b>` : ''));
    if (sc && t && rs){ const c = worst.mag / (rs[0] * t); out.crush = c; steps.push(step('Crushing check', `σ_c = R_max / (d t) = ${f(worst.mag)} / (${rs[0]} × ${f(t)}) = <b>${f(c)} MPa</b> ${c <= sc ? '≤' : '>'} ${f(sc)} MPa ⇒ ${c <= sc ? 'safe' : 'NOT safe'}`)); }
  }
  if (tau && d){ const Pmax = PI / 4 * d * d * tau * P / worst.mag; out.Pmax = Pmax; steps.push(step('Largest load', `Each fastener can carry (π/4) d² τ = ${f(PI / 4 * d * d * tau)} N`, `R_max is proportional to P ⇒ P = ${f(PI / 4 * d * d * tau)} × ${f(P)} / ${f(worst.mag)} = <b>${f(Pmax)} N</b>`)); }
  if (mu){ out.Pex = worst.mag / mu; steps.push(step('Friction-grip bolt (no shear on the shank)', `P_ex = R_max / μ = ${f(worst.mag)} / ${f(mu)} = <b>${f(out.Pex)} N</b> axial force per bolt`)); }
  return {ans: out, steps};
};

/* ======================= 6. BOLTED CONNECTIONS ======================= */
M.GRADES = {'3.6': [300, 180], '4.6': [400, 240], '4.8': [400, 320], '5.6': [500, 300], '5.8': [500, 400], '6.8': [600, 480], '8.8': [800, 640], '9.8': [900, 720], '10.9': [1000, 900], '12.9': [1200, 1080]};
M.boltTorque = ({d, p, Fa, mu = 0.2, beta = 30, di}) => {
  di = di || 0.85 * d;
  const dm = (d + di) / 2, rm1 = dm / 2, rm2 = (1.5 * d + d + 2) / 4, mu1 = mu / Math.cos(rad(beta)), ta = p / (PI * dm);
  const T1 = Fa * rm1 * (mu1 + ta) / (1 - mu1 * ta), T2 = Fa * rm2 * mu, T = T1 + T2;
  return {ans: {di, dm, rm1, rm2, mu1, tanA: ta, T1, T2, T, Tn: T / 1000}, steps: [
    step('Geometry', `Core diameter dᵢ ≈ 0.85 d = ${f(di)} mm`, `Mean diameter d_m = (d + dᵢ)/2 = (${f(d)} + ${f(di)})/2 = ${f(dm)} mm`, `Mean radius of the thread r_m1 = d_m/2 = ${f(dm)}/2 = <b>${f(rm1)} mm</b>`, `Flat (head/nut) mean radius r_m2 = (1.5d + (d + 2))/4 = (1.5 × ${f(d)} + ${f(d)} + 2)/4 = <b>${f(rm2)} mm</b>`),
    step('Friction', `μ′ = μ / cos β = ${f(mu)} / cos ${f(beta)}° = <b>${f(mu1)}</b>`, `tan α = p / (π d_m) = ${f(p)} / (π × ${f(dm)}) = <b>${f(ta)}</b>`),
    step('Torques', `Threads: T₁ = F_a r_m1 (μ′ + tan α)/(1 − μ′ tan α) = ${f(Fa)} × ${f(rm1)} × (${f(mu1)} + ${f(ta)})/(1 − ${f(mu1)} × ${f(ta)}) = <b>${f(T1)} N·mm</b>`, `Flat surface: T₂ = F_a r_m2 μ = ${f(Fa)} × ${f(rm2)} × ${f(mu)} = <b>${f(T2)} N·mm</b>`, `Tightening torque T = T₁ + T₂ = <b>${f(T)} N·mm = ${f(T / 1000)} N·m</b>`)]};
};
// stiffness: segments [[L, d, E]] in series; area = π d²/4
M.stiffness = ({segs, name = 'b'}) => {
  const ar = (d, h) => d * d - (h || 0) ** 2, terms = segs.map(([L, d, E, h]) => { if (!(ar(d, h) > 0)) throw new Error('The hole must be smaller than the outer diameter.'); return 4 * L / (E * PI * ar(d, h)); }), inv = terms.reduce((a, b) => a + b, 0), C = 1 / inv;
  return {ans: {C, inv}, steps: [step(`Stiffness C_${name} (springs in series)`, '1/C = Σ L/(E A)', segs.some(q => q[3]) ? 'Area of a ring: A = (π/4)(D² − d_h²)' : 'Area of a round part: A = (π/4) d²', segs.map(([L, d, E, h], i) => `Part ${i + 1}: (4 × ${f(L)})/(${f(E)} × π × ${h ? `(${f(d)}² − ${f(h)}²)` : f(d) + '²'}) = ${f(terms[i], 4)} mm/N`), `1/C = ${f(inv, 4)} ⇒ C_${name} = <b>${f(C)} N/mm</b>`)]};
};
M.boltLoads = ({Pex, Pr, prPct, Cb, Cj, d, grade, T1, n = 2}) => {
  if (Pr == null) Pr = prPct / 100 * Pex;
  const kb = Cb / (Cb + Cj), kj = Cj / (Cb + Cj);
  const Pi = Pr + Pex * kj, Pmax = Pi + Pex * kb;
  const steps = [
    step('Residual (joint) load', prPct != null ? `P_r = ${f(prPct)} % × P_ex = <b>${f(Pr)} N</b>` : `P_r = <b>${f(Pr)} N</b>`),
    step('Load sharing', `Bolt: C_b/(C_b + C_j) = ${f(Cb)}/(${f(Cb)} + ${f(Cj)}) = <b>${f(kb)}</b>`, `Joint: C_j/(C_b + C_j) = ${f(Cj)}/(${f(Cb)} + ${f(Cj)}) = <b>${f(kj)}</b>`),
    step('Initial tension (pre-load)', `P_i = P_r + P_ex C_j/(C_b + C_j) = ${f(Pr)} + ${f(Pex)} × ${f(kj)} = <b>${f(Pi)} N</b>`),
    step('Maximum bolt load', `P_max = P_i + P_ex C_b/(C_b + C_j) = ${f(Pi)} + ${f(Pex)} × ${f(kb)} = <b>${f(Pmax)} N</b>`)];
  const out = {Pr, Pi, Pmax, kb, kj};
  if (d){
    const dc = 0.85 * d, Ac = PI / 4 * dc * dc, sig = Pi / Ac;
    Object.assign(out, {dc, Ac, sig});
    const lines = [`Core diameter d_c = 0.85 d = 0.85 × ${f(d)} = ${f(dc)} mm`, `Core area A_c = (π/4) d_c² = (π/4) × ${f(dc)}² = ${f(Ac)} mm²`, `σ = P_i/A_c = ${f(Pi)}/${f(Ac)} = <b>${f(sig)} MPa</b>`];
    if (T1 != null){ const tau = 16 * T1 / (PI * dc ** 3), tc = Math.sqrt((sig / 2) ** 2 + tau ** 2); Object.assign(out, {tau, tc, syReq: tc * n / 0.6}); lines.push(`τ = (16 T₁)/(π d_c³) = (16 × ${f(T1)})/(π × ${f(dc)}³) = <b>${f(tau)} MPa</b>`, `τ_comb = √((σ/2)² + τ²) = √((${f(sig)}/2)² + ${f(tau)}²) = <b>${f(tc)} MPa</b>`, 'The allowable shear stress must be at least τ_comb: (0.6 σ_y)/n ≥ τ_comb', `σ_y ≥ (${f(tc)} × ${f(n)})/0.6`, `σ_y ≥ <b>${f(out.syReq)} MPa</b>`); }
    steps.push(step('Assembly stresses', lines));
    if (grade && M.GRADES[grade]){ const sy = M.GRADES[grade][1], Pall = sy * Ac; Object.assign(out, {sy, Pall, nWork: Pall / Pmax}); steps.push(step(`Working check (grade ${grade}: σ_y = ${sy} MPa)`, `P_all = σ_y A_c = ${sy} × ${f(Ac)} = <b>${f(Pall)} N</b>`, `Factor of safety n = P_all/P_max = ${f(Pall)}/${f(Pmax)} = <b>${f(Pall / Pmax)}</b> ⇒ ${Pall >= Pmax ? 'safe' : 'NOT safe'}`, out.tc != null ? `Assembly: 0.6σ_y/n = ${f(0.6 * sy / n)} MPa vs τ_comb ${f(out.tc)} MPa ⇒ ${0.6 * sy / n >= out.tc ? 'OK' : 'choose a higher grade'}` : '')); }
  }
  return {ans: out, steps};
};
// external load per bolt: pressure vessel cover
M.vesselBolts = ({p, D, n}) => { const A = PI / 4 * D * D, Pex = p * A / n; return {ans: {A, Pex}, steps: [step('External load per bolt', `A = π D²/4 = π × ${f(D)}²/4 = ${f(A)} mm²`, `P_ex = p A / n = ${f(p)} × ${f(A)} / ${n} = <b>${f(Pex)} N</b>`)]}; };
// bracket with tilting: rows [[distance from tilting edge, bolts in row]], moment M = W × L about the edge
M.tilting = ({W, L, rows, Fn = 0, Fs = 0, mu = 0, nb}) => {
  const M0 = W * L, S = rows.reduce((s, [l, k]) => s + k * l * l, 0), lmax = Math.max(...rows.map(r => r[0]));
  const nT = nb || rows.reduce((s, r) => s + r[1], 0);
  const Ft = M0 * lmax / S, direct = Fn / nT, sh = mu ? Fs / (mu * nT) : 0, Pex = Ft + direct + sh;
  return {ans: {M: M0, S, Ft, direct, sh, Pex}, steps: [
    step('Tilting about the edge', `Moment M = W × L = ${f(W)} × ${f(L)} = ${f(M0)} N·mm`, `Bolt loads are proportional to their distance from the edge: F/l = const`,
      'M = Σ n F l = (F_max/l_max) × Σ n l²', `Σ n l² = ${rows.map(([l, k]) => `${k}×${f(l)}²`).join(' + ')} = ${f(S)}`, `F_max (one bolt, l = ${f(lmax)}) = M l_max / Σ n l² = <b>${f(Ft)} N</b>`),
    step('External load on the critical bolt', Fn ? `Direct normal: ${f(Fn)} / ${nT} = ${f(direct)} N` : '', Fs && mu ? `Direct shear by friction: F_s/(μ n) = ${f(Fs)} / (${f(mu)} × ${nT}) = ${f(sh)} N` : '', `P_ex = <b>${f(Pex)} N</b>`)]};
};
M.soderberg = ({Fmax, Fmin, A, sy, se}) => {
  const sm = (Fmax + Fmin) / 2 / A, sv = (Fmax - Fmin) / 2 / A, n = 1 / (sm / sy + sv / se);
  return {ans: {sm, sv, n}, steps: [step('Mean and variable stresses', `σ_mean = (F_max + F_min)/(2A) = (${f(Fmax)} + ${f(Fmin)})/(2 × ${f(A)}) = <b>${f(sm)} MPa</b>`, `σ_var = (F_max − F_min)/(2A) = (${f(Fmax)} − ${f(Fmin)})/(2 × ${f(A)}) = <b>${f(sv)} MPa</b>`),
    step("Soderberg line", `1/n = σ_mean/σ_y + σ_var/σ_en = ${f(sm)}/${f(sy)} + ${f(sv)}/${f(se)} = ${f(1 / n)}`, `n = <b>${f(n)}</b> ${n >= 1 ? '(inside the safe zone)' : '(outside the safe zone: upgrade the bolt)'}`)]};
};

/* ======================= 7. WELDED JOINTS ======================= */
M.WELD_SCF = {'Reinforced butt weld': 1.2, 'Toe of transverse fillet weld': 1.5, 'End of parallel fillet weld': 2.7, 'T-butt joint with sharp corner': 2.0};
// fillet welds: nt transverse welds of length lt each and np parallel welds of length lp each; solve for the missing item
M.fillet = ({s, P, st = 0, tau = 0, nt = 0, np = 0, lt = 0, lp = 0, find = 'P', add = 12.5, kt = 1, kp = 1}) => {
  const sa = st / kt, ta = tau / kp, ct = 0.707 * s * sa, cp = 0.707 * s * ta;
  const steps = [];
  if (kt !== 1 || kp !== 1) steps.push(step('Fatigue: stress concentration factors (Table 10.6)', kt !== 1 ? `σ_t = ${f(st)} / ${f(kt)} = ${f(sa)} MPa` : '', kp !== 1 ? `τ = ${f(tau)} / ${f(kp)} = ${f(ta)} MPa` : ''));
  steps.push(step('Strength of one weld per mm (throat t = 0.707 s)', nt ? `Transverse (tension): 0.707 s σ_t = 0.707 × ${f(s)} × ${f(sa)} = ${f(ct)} N/mm` : '', np ? `Parallel (shear): 0.707 s τ = 0.707 × ${f(s)} × ${f(ta)} = ${f(cp)} N/mm` : ''));
  const out = {ct, cp}, T = nt * ct * lt;
  const eqs = `P = ${nt ? `${nt} × 0.707 s l_t σ_t` : ''}${nt && np ? ' + ' : ''}${np ? `${np} × 0.707 s l_p τ` : ''}${nt === 2 && !np ? ' = 1.414 s l σ_t' : ''}${np === 2 && !nt ? ' = 1.414 s l τ' : ''}`;
  if (find === 'P'){ const v = T + np * cp * lp; out.P = v; steps.push(step('Load the joint can carry', eqs, `P = ${nt ? `${nt} × ${f(ct)} × ${f(lt)}` : ''}${nt && np ? ' + ' : ''}${np ? `${np} × ${f(cp)} × ${f(lp)}` : ''} = <b>${f(v)} N</b>`)); }
  else if (find === 'lp'){ const l = (P - T) / (np * cp); Object.assign(out, {l, lTot: l + add}); steps.push(step('Length of each parallel weld', eqs, nt ? `Transverse welds carry ${f(T)} N` : '', `l = ${nt ? `(${f(P)} − ${f(T)})` : f(P)} / (${np} × ${f(cp)}) = <b>${f(l)} mm</b>`, add ? `Adding ${f(add)} mm for starting and stopping the weld run: <b>${f(l + add)} mm</b>` : '')); }
  else if (find === 'lt'){ const l = (P - np * cp * lp) / (nt * ct); Object.assign(out, {l, lTot: l + add}); steps.push(step('Length of each transverse weld', eqs, `l = ${f(P - np * cp * lp)} / (${nt} × ${f(ct)}) = <b>${f(l)} mm</b>`, add ? `+ ${f(add)} mm ⇒ <b>${f(l + add)} mm</b>` : '')); }
  else if (find === 's'){ const v = P / (0.707 * (nt * sa * lt + np * ta * lp)); out.s = v; steps.push(step('Size of weld', eqs, `s = ${f(P)} / (0.707 × (${nt} × ${f(sa)} × ${f(lt)} + ${np} × ${f(ta)} × ${f(lp)})) = <b>${f(v)} mm</b>`)); }
  return {ans: out, steps};
};
// plate welded with one transverse + two parallel welds (Khurmi 10.5 / 10.6)
M.filletPlate = ({b, t, st, tau, kt = 1, kp = 1, add = 12.5, single = true}) => {
  const P = b * t * st, l1 = b - add, sa = st / kt, ta = tau / kp;
  const P1 = 0.707 * t * l1 * sa, k2 = 1.414 * t * ta, l2 = (P - P1) / k2;
  return {ans: {P, l1, P1, l2, l2Tot: l2 + add}, steps: [
    step('Load the plate can carry', `P = b t σ_t = ${f(b)} × ${f(t)} × ${f(st)} = <b>${f(P)} N</b> (weld size s = plate thickness)`),
    (kt !== 1 || kp !== 1) ? step('Fatigue loading', `σ_t = ${f(st)}/${f(kt)} = ${f(sa)} MPa, τ = ${f(tau)}/${f(kp)} = ${f(ta)} MPa`) : null,
    step('Single transverse weld', `Effective length l₁ = b − ${f(add)} = <b>${f(l1)} mm</b>`, `P₁ = 0.707 s l₁ σ_t = 0.707 × ${f(t)} × ${f(l1)} × ${f(sa)} = <b>${f(P1)} N</b>`),
    step('Double parallel fillet welds', `P₂ = 1.414 s l₂ τ = 1.414 × ${f(t)} × l₂ × ${f(ta)} = ${f(k2)} l₂`, `P = P₁ + P₂ ⇒ l₂ = (${f(P)} − ${f(P1)}) / ${f(k2)} = <b>${f(l2)} mm</b>`, `Adding ${f(add)} mm: each parallel weld = <b>${f(l2 + add)} mm</b>`)].filter(Boolean)};
};
// circular fillet weld around a rod: torsion and/or bending
M.circularWeld = ({d, s, T, Mb, tau, sb}) => {
  const st = [], out = {};
  if (!(d > 0)) throw new Error('Enter the rod diameter d.');
  if (s == null){ // size of the weld from the load and the allowable stress
    if (T != null && tau){ const v = 2.83 * T / (PI * tau * d * d); out.s = v; st.push(step('Weld size for the torque', 'τ = 2.83 T / (π s d²)', `s = 2.83 T / (π τ d²)`, `s = 2.83 × ${f(T)} / (π × ${f(tau)} × ${f(d)}²)`, `s = <b>${f(v)} mm</b>`)); }
    if (Mb != null && sb){ const v = 5.66 * Mb / (PI * sb * d * d); st.push(step('Weld size for the bending moment', 'σ_b = 5.66 M / (π s d²)', `s = 5.66 M / (π σ_b d²)`, `s = 5.66 × ${f(Mb)} / (π × ${f(sb)} × ${f(d)}²)`, `s = <b>${f(v)} mm</b>`)); out.s = Math.max(v, out.s || 0); }
    if (out.s == null) throw new Error('Enter the weld size s, or a load with its allowable stress to find s.');
    return {ans: out, steps: st};
  }
  if (T != null){ const v = 2.83 * T / (PI * s * d * d); out.tau = v; st.push(step('Torsion', `τ_max = 2.83 T / (π s d²) = 2.83 × ${f(T)} / (π × ${f(s)} × ${f(d)}²) = <b>${f(v)} MPa</b>`)); }
  if (Mb != null){ const v = 5.66 * Mb / (PI * s * d * d); out.sb = v; st.push(step('Bending', `σ_b = 5.66 M / (π s d²) = 5.66 × ${f(Mb)} / (π × ${f(s)} × ${f(d)}²) = <b>${f(v)} MPa</b>`)); }
  if (T == null && tau){ const v = tau * PI * s * d * d / 2.83; out.T = v; st.push(step('Maximum torque', `T = τ π s d² / 2.83 = ${f(tau)} × π × ${f(s)} × ${f(d)}² / 2.83 = <b>${f(v)} N·mm = ${f(v / 1e6)} kN·m</b>`)); }
  if (Mb == null && sb){ const v = sb * PI * s * d * d / 5.66; out.M = v; st.push(step('Maximum bending moment', `M = (σ_b π s d²)/5.66 = (${f(sb)} × π × ${f(s)} × ${f(d)}²)/5.66 = <b>${f(v)} N·mm</b>`)); }
  return {ans: out, steps: st};
};
// long fillet welds (two) subjected to torsion: τ = 4.242 T / (s l²)
M.longWeldTorsion = ({l, s, T, tau}) => {
  if (T != null){ const v = 4.242 * T / (s * l * l); return {ans: {tau: v}, steps: [step('Shear stress', `τ = 3T/(t l²) with t = 0.707 s ⇒ τ = 4.242 T / (s l²) = 4.242 × ${f(T)} / (${f(s)} × ${f(l)}²) = <b>${f(v)} MPa</b>`)]}; }
  const v = tau * s * l * l / 4.242; return {ans: {T: v}, steps: [step('Maximum torque', `T = τ s l² / 4.242 = ${f(tau)} × ${f(s)} × ${f(l)}² / 4.242 = <b>${f(v)} N·mm = ${f(v / 1e6)} kN·m</b>`)]};
};
M.buttWeld = ({t, t2, l, st}) => {
  const P = (t2 ? t + t2 : t) * l * st;
  return {ans: {P}, steps: [step('Butt joint in tension', t2 ? `Double-V: P = (t₁ + t₂) l σ_t = (${f(t)} + ${f(t2)}) × ${f(l)} × ${f(st)} = <b>${f(P)} N</b>` : `Single-V / square: P = t l σ_t = ${f(t)} × ${f(l)} × ${f(st)} = <b>${f(P)} N</b>`)]};
};
// eccentric weld group in its plane: lines [[x1,y1,x2,y2]], load P at (lx,ly) with angle; find τ for size s or the size for τ_allow
M.eccWeld = ({lines, P, ang = -90, lx, ly, s, tau, T}) => {
  if (!lines || !lines.length) throw new Error('Give the weld lines');
  if (T == null && !(P > 0)) throw new Error('Enter the load P, or a torque T.');
  const segs = lines.map(([x1, y1, x2, y2]) => ({x1, y1, x2, y2, L: Math.hypot(x2 - x1, y2 - y1), cx: (x1 + x2) / 2, cy: (y1 + y2) / 2}));
  const Lt = segs.reduce((a, q) => a + q.L, 0); if (!Lt) throw new Error('Give the weld lines');
  const gx = segs.reduce((a, q) => a + q.L * q.cx, 0) / Lt, gy = segs.reduce((a, q) => a + q.L * q.cy, 0) / Lt;
  const Ju = segs.reduce((a, q) => a + q.L ** 3 / 12 + q.L * ((q.cx - gx) ** 2 + (q.cy - gy) ** 2), 0); // per unit throat
  const ux = Math.cos(rad(ang)), uy = Math.sin(rad(ang)), P_ = P || 0, Mz = (P ? (lx - gx) * P * uy - (ly - gy) * P * ux : 0) + (T || 0);
  // per unit throat: primary = P/Lt, secondary = M r / Ju; worst corner
  const pts = []; segs.forEach(q => { pts.push([q.x1, q.y1], [q.x2, q.y2]); });
  let worst = null;
  pts.forEach(([x, y]) => { const rx = x - gx, ry = y - gy, sx = -Mz * ry / Ju, sy = Mz * rx / Ju, vx = P_ / Lt * ux + sx, vy = P_ / Lt * uy + sy, m = Math.hypot(vx, vy); if (!worst || m > worst.m) worst = {x, y, m, r: Math.hypot(rx, ry), sec: Math.hypot(sx, sy)}; });
  const steps = [step('Weld group', `Total length Σl = ${f(Lt)} mm`, `Centroid G = (${f(gx)}, ${f(gy)}) mm`, `Polar moment per unit throat J_u = Σ (l³/12 + l r²) = ${f(Ju)} mm³`, `Moment about G: M = <b>${f(Math.abs(Mz))} N·mm</b>`),
    step('Stresses per unit throat thickness', P_ ? `Primary τ₁·t = P/Σl = ${f(P_)}/${f(Lt)} = ${f(P_ / Lt)} N/mm` : 'A pure torque: there is no direct shear.', `Farthest point: (${f(worst.x)}, ${f(worst.y)}) mm`, `r = ${f(worst.r)} mm`, `Secondary τ₂·t = (M r)/J_u = (${f(Math.abs(Mz))} × ${f(worst.r)})/${f(Ju)} = ${f(worst.sec)} N/mm`, `Resultant (vector sum) τ·t = <b>${f(worst.m)} N/mm</b>`)];
  const out = {gx, gy, Ju, M: Mz, Lt, unit: worst.m};
  if (s){ out.tau = worst.m / (0.707 * s); steps.push(step('Maximum shear stress', `Throat t = 0.707 s = ${f(0.707 * s)} mm ⇒ τ = ${f(worst.m)} / ${f(0.707 * s)} = <b>${f(out.tau)} MPa</b>`)); }
  if (tau && !s){ out.s = worst.m / (0.707 * tau); steps.push(step('Size of weld', `t = ${f(worst.m)} / ${f(tau)} = ${f(worst.m / tau)} mm ⇒ s = t / 0.707 = <b>${f(out.s)} mm</b>`)); }
  if (tau && s){ const big = 0.707 * s * tau / worst.m; if (P_) out.Pmax = P_ * big; else out.Tmax = T * big; steps.push(step(P_ ? 'Largest load for τ_allow' : 'Largest torque for τ_allow', `${P_ ? 'P' : 'T'} = ${f(P_ || T)} × ${f(0.707 * s * tau)} / ${f(worst.m)} = <b>${f(P_ ? out.Pmax : out.Tmax)} ${P_ ? 'N' : 'N·mm'}</b>`)); }
  return {ans: out, steps};
};

root.mechcalc = M;
if (typeof module !== 'undefined') module.exports = M;
})(typeof window !== 'undefined' ? (window.EC = window.EC || {}) : typeof module === 'undefined' && typeof self !== 'undefined' ? (self.EC = self.EC || {}) : this);
