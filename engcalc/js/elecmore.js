/* Electric-circuit engine, part 2 (adds to EC.esolve, no DOM): AC steady state with phasors (nodal, mesh, power,
   frequency response), second-order RLC transients, a second switching instant, source transformation,
   checking the student's own equations, netlist → drawing, transistor load line and sensor sweeps. */
(function(root){
'use strict';
const X = typeof module !== 'undefined' && module.exports ? require('./elecsolve.js') : root.EC.esolve;
const {H, note, eqd, fr, err, ok, lin, ladd, lsc, lsubst, gauss, prune, esc} = X._;
const eigs = typeof module !== 'undefined' && module.exports ? require('./eigs.js') : root.EC.eigs;
const {num, unit, sub, parseVal, build, mna, pinsOf, storage, pickRef, nodeNames, variant, DEP, VT} = X, IT = {I: 1, G: 1, F: 1}, MINUS = '−';

// ---------- complex numbers as [re, im] ----------
const cx = {add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]], mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
  div(a, b){ const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, sc: (a, k) => [a[0] * k, a[1] * k], conj: a => [a[0], -a[1]],
  abs: a => Math.hypot(a[0], a[1]), arg: a => cx.abs(a) < 1e-15 ? 0 : Math.atan2(a[1], a[0]) * 180 / Math.PI, pol: (m, d) => [m * Math.cos(d * Math.PI / 180), m * Math.sin(d * Math.PI / 180)]};
function cgauss(A, b){
  const n = A.length, M = A.map((r, i) => [...r.map(z => [...z]), [...b[i]]]), sc = Math.max(1e-300, ...A.flat().map(cx.abs));
  for (let c = 0; c < n; c++){
    let p = c; for (let r = c + 1; r < n; r++) if (cx.abs(M[r][c]) > cx.abs(M[p][c])) p = r;
    if (cx.abs(M[p][c]) < 1e-13 * sc) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++){ if (r === c) continue; const f = cx.div(M[r][c], M[c][c]); if (f[0] || f[1]) for (let k = c; k <= n; k++) M[r][k] = cx.sub(M[r][k], cx.mul(f, M[c][k])); }
  }
  return M.map((r, i) => cx.div(r[n], r[i]));
}
const deg = d => { const r = +d.toFixed(2); return (r === 0 ? '0' : String(r).replace('-', MINUS)) + '°'; };
const pol = (z, u, s) => `${unit(cx.abs(z), u, s)} ∠${deg(cx.arg(z))}`;
function rect(z, u){ // a + jb with one prefix for both parts
  const m = Math.max(Math.abs(z[0]), Math.abs(z[1])); if (m < 1e-12) return '0' + (u ? ' ' + u : '');
  const P = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']], [f, p] = u ? (P.find(q => m >= q[0] * 0.9995) || P[7]) : [1, ''];
  const a = Math.abs(z[0]) < 1e-10 * m ? 0 : z[0] / f, b = Math.abs(z[1]) < 1e-10 * m ? 0 : z[1] / f, js = `j${num(Math.abs(b))}`;
  const s = !b ? num(a) : !a ? (b < 0 ? MINUS : '') + js : `${num(a)} ${b < 0 ? MINUS : '+'} ${js}`;
  return (u && a && b ? `(${s})` : s) + (u ? ` ${p}${u}` : '');
}

// ====================================================================================
// AC STEADY STATE
// ====================================================================================
const Zof = (e, w) => e.xf ? null : e.t === 'R' ? [e.val, 0] : e.t === 'L' ? [0, w * e.val] : e.t === 'C' ? [0, -1 / (w * e.val)] : null;
function cmna(N, w, ph, ref){
  if (ref == null) ref = pickRef(N).ref;
  const idx = new Map(); let n = 0; for (let k = 0; k < N.n; k++) if (k !== ref) idx.set(k, n++);
  N.el.filter(e => VT[e.t] || e.t === 'OA' || e.xf).forEach(e => idx.set('i' + e.id, n++));
  const A = Array.from({length: n}, () => Array.from({length: n}, () => [0, 0])), z = Array.from({length: n}, () => [0, 0]);
  const put = (r, c, v) => { if (r != null && c != null) A[r][c] = cx.add(A[r][c], v); }, ri = k => k === ref ? null : idx.get(k), one = [1, 0], neg = [-1, 0];
  const src = e => cx.pol(e.val, ph[e.id] || 0), gk = q => q.kind === 'v' ? 1 : 1 / q.c.val;
  for (const e of N.el){
    const a = ri(e.a), b = ri(e.b), Z = Zof(e, w);
    if (Z){ const y = cx.div(one, Z), m = cx.sc(y, -1); put(a, a, y); put(b, b, y); put(a, b, m); put(b, a, m); continue; }
    if (e.t === 'I'){ const s = src(e); if (a != null) z[a] = cx.sub(z[a], s); if (b != null) z[b] = cx.add(z[b], s); continue; }
    const q = DEP[e.t] ? N.ctrls[e.cv] : null, ctl = (row, s) => { const k = s * e.k * gk(q); put(row, ri(q.c.a), [k, 0]); put(row, ri(q.c.b), [-k, 0]); };
    if (e.t === 'G' || e.t === 'F'){ ctl(a, 1); ctl(b, -1); continue; }
    if (e.t === 'GV'){ put(a, ri(e.cp), [e.k, 0]); put(a, ri(e.cn), [-e.k, 0]); put(b, ri(e.cp), [-e.k, 0]); put(b, ri(e.cn), [e.k, 0]); continue; }
    const j = idx.get('i' + e.id);
    if (e.t === 'OA'){ put(a, j, one); put(j, ri(e.p), one); put(j, ri(e.n), neg); if (e.gbw > 0) put(j, a, [-5e-6, -w / (2 * Math.PI * e.gbw)]); continue; } // real op-amp: 1/A(jω) = 1/A₀ + jf/GBW
    if (e.xf){ const x = e.xf, o = idx.get('i' + x.mate), m = N.el.find(q => q.id === x.mate); put(a, j, one); put(b, j, neg);
      if (!x.ideal){ put(j, a, one); put(j, b, neg); put(j, j, [0, -w * e.val]); put(j, o, [0, -w * x.M]); } else if (x.side === 1){ put(j, a, one); put(j, b, neg); put(j, ri(m.a), [-x.n, 0]); put(j, ri(m.b), [x.n, 0]); } else { put(j, j, one); put(j, o, [x.n, 0]); } continue; }
    put(a, j, one); put(b, j, neg); put(j, a, one); put(j, b, neg);
    if (e.t === 'V') z[j] = src(e); else ctl(j, -1);
  }
  const x = n ? cgauss(A, z) : []; if (!x) return null;
  const v = []; for (let k = 0; k < N.n; k++) v[k] = k === ref ? [0, 0] : x[idx.get(k)];
  const cv = N.ctrls.map(q => cx.sc(cx.sub(v[q.c.a], v[q.c.b]), gk(q))), I = {}, Vd = {};
  N.el.forEach(e => { Vd[e.id] = cx.sub(v[e.a], v[e.b]); const Z = Zof(e, w); I[e.id] = Z ? cx.div(Vd[e.id], Z) : e.t === 'I' ? src(e) : e.t === 'GV' ? cx.sc(cx.sub(v[e.cp], v[e.cn]), e.k) : IT[e.t] ? cx.sc(cv[e.cv], e.k) : x[idx.get('i' + e.id)]; });
  return {v, I, Vd, cv, ref};
}
// complex linear expressions for the mesh equations: {t: {key: z}, c: z}
const cl = (t = {}, c = [0, 0]) => ({t, c}), clAdd = (a, b, s = 1) => { const t = Object.assign({}, a.t); for (const k in b.t) t[k] = cx.add(t[k] || [0, 0], cx.sc(b.t[k], s)); return {t, c: cx.add(a.c, cx.sc(b.c, s))}; }, clMul = (a, z) => { const t = {}; for (const k in a.t) t[k] = cx.mul(a.t[k], z); return {t, c: cx.mul(a.c, z)}; };
const Zt = z => { const s = rect(z); return / [+−] /.test(s) ? `(${s})` : s; };
function acMesh(N, w, ph, R){
  if (N.el.some(e => e.t === 'OA' || DEP[e.t] || e.t === 'GV' || e.xf) || N.ties) return null;
  const fc = X.faces(N); if (fc.err || !fc.M.length) return fc.err ? {html: note(fc.err)} : null;
  const M = fc.M, side = new Map(N.el.map(e => [e, []])); M.forEach(m => m.els.forEach(x => side.get(x.e).push({m, d: x.d})));
  const ih = m => `I<sub>${m.n}</sub>`, gp = M.map((m, i) => i), gf = k => gp[k] === k ? k : (gp[k] = gf(gp[k])), outer = new Set(), eqs = []; let h = '';
  for (const e of N.el.filter(x => x.t === 'I')){ const s = side.get(e); if (!s.length) return null;
    if (s.length === 1) outer.add(s[0].m.n - 1); else gp[gf(s[0].m.n - 1)] = gf(s[1].m.n - 1);
    const val = cx.pol(e.val, ph[e.id] || 0); let l = cl({}, cx.sc(val, -1)); s.forEach(q => { l = clAdd(l, cl({[q.m.n]: [1, 0]}), q.d); });
    eqs.push(l); h += note(`${sub(e.lab)} fixes ${s.length === 1 ? 'a mesh current' : 'the difference of two mesh currents (supermesh)'}:`) + eqd(`${s.sort((p, q) => q.d - p.d).map((q, i) => (q.d < 0 ? (i ? ` ${MINUS} ` : MINUS) : i ? ' + ' : '') + ih(q.m)).join('')} = ${rect(val)} A`); }
  const groups = new Map(); M.forEach((m, i) => { const k = gf(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); });
  for (const ms of groups.values()){
    if (ms.some(m => outer.has(m.n - 1))) continue;
    const T = []; let l = cl();
    ms.forEach(m => m.els.forEach(x => { const e = x.e; if (e.t === 'I') return; const o = side.get(e).find(s => s.m !== m); if (o && ms.includes(o.m)) return;
      if (e.t === 'V'){ const s = cx.pol(e.val, ph[e.id] || 0); T.push(`${x.d > 0 ? '+' : MINUS} ${pol(s, 'V')}`); l = clAdd(l, cl({}, s), x.d); return; }
      const Z = Zof(e, w); T.push(`+ ${Zt(Z)}${o ? `(${ih(m)} ${MINUS} ${ih(o.m)})` : ih(m)}`); l = clAdd(l, clMul(clAdd(cl({[m.n]: [1, 0]}), o ? cl({[o.m.n]: [1, 0]}) : cl(), -1), Z)); }));
    eqs.push(l); h += note(`<b>${ms.length > 1 ? 'Supermesh ' + ms.map(m => m.n).join(', ') : 'Mesh ' + ms[0].n}</b> — KVL with impedances:`) + eqd(T.join(' ').replace(/^\+ /, '') + ' = 0');
  }
  if (eqs.length !== M.length) return null;
  const x = cgauss(eqs.map(l => M.map(m => l.t[m.n] || [0, 0])), eqs.map(l => cx.sc(l.c, -1))); if (!x) return null;
  const good = N.el.every(e => { const s = side.get(e); if (!s.length) return true; const i = s.reduce((t, q) => cx.add(t, cx.sc(x[q.m.n - 1], q.d)), [0, 0]); return cx.abs(cx.sub(i, R.I[e.id])) < 1e-6 * Math.max(1e-6, cx.abs(i)); });
  return {html: h + eqd(M.map((m, i) => `${ih(m)} = ${rect(x[i], 'A')} = <b>${pol(x[i], 'A')}</b>`).join('<br>')), x, good};
}
function bodeSVG(pts, f0, u, lab){
  const W = 330, L = 46, Rr = 10, T = 12, h1 = 92, gap = 22, h2 = 70, Hh = T + h1 + gap + h2 + 22, m = pts.map(p => cx.abs(p.z)), mx = Math.max(...m, 1e-30), a = Math.log10(pts[0].f), b = Math.log10(pts[pts.length - 1].f);
  const x = f => L + (W - L - Rr) * (Math.log10(f) - a) / (b - a), y = v => T + h1 * (1 - v / mx), y2 = d => T + h1 + gap + h2 * (180 - d) / 360, path = g => pts.map((p, i) => (i && Number.isFinite(g(p)) ? 'L' : 'M') + x(p.f).toFixed(1) + ' ' + g(p).toFixed(1)).join('');
  const tx = (X0, Y0, s, an = 'middle') => `<text x="${X0}" y="${Y0}" text-anchor="${an}">${s}</text>`, dec = []; for (let d = Math.ceil(a); d <= b; d++) dec.push(d);
  return `<svg class="eqv tplot" viewBox="0 0 ${W} ${Hh}"><path d="M${L} ${T}V${T + h1}H${W - Rr}M${L} ${T + h1 + gap}V${T + h1 + gap + h2}H${W - Rr}" style="fill:none"/><path d="${path(p => y(cx.abs(p.z)))}" style="fill:none;stroke:var(--acc);stroke-width:2.2"/><path d="${path(p => y2(cx.arg(p.z)))}" style="fill:none;stroke:var(--g1);stroke-width:1.8"/>` +
    `<path d="M${x(f0)} ${T}V${T + h1 + gap + h2}" style="fill:none;stroke-dasharray:3 4;opacity:.6"/>` + tx(L - 4, y(mx) + 6, unit(mx, u, 3), 'end') + tx(L - 4, T + h1, '0', 'end') + tx(L - 4, y2(180) + 6, '180°', 'end') + tx(L - 4, y2(0) + 4, '0°', 'end') + tx(L - 4, y2(-180), '−180°', 'end') +
    tx(L + 6, T + 8, `|${lab}|`, 'start') + tx(L + 6, T + h1 + gap + 9, 'phase', 'start') + dec.map(d => tx(x(10 ** d), Hh - 6, unit(10 ** d, 'Hz', 2).replace(' ', ''))).join('') + '</svg>';
}
// small-signal model of every diode and transistor at the DC operating point
function smallSignal(D, N){
  const Nd = build(D), dc = ok(Nd) ? X.dcSolve(Nd) : null; if (!dc || !dc.op || dc.op.fail || !dc.R) return {err: 'The DC operating point must exist before a small-signal analysis. Check the supplies in the Nodal tab.'};
  const VT0 = X._.VTH(25), va = id => { const p = D.parts.find(q => q.id === id); return p ? parseVal(p.va) : NaN; }, el = [], rows = [], warn = [], R = (id, lab, a, b, val) => el.push({id, t: 'R', lab, a, b, val, ss: 1}), GV = (id, lab, a, b, cp, cn, k) => el.push({id, t: 'GV', lab, a, b, cp, cn, k, ss: 1});
  dc.op.rd.forEach(r => { const d = N.nl.find(q => q.id === r.d.id), L = sub(d.lab);
    if (d.t === 'D'){ if (r.st === 'off'){ rows.push(`${L} is off: an open circuit for small signals.`); return; } const I = Math.abs(r.id), n = d.exp ? d.nn : 1, rd = n * VT0 / Math.max(I, 1e-12); R(d.id + .1, 'rd_' + d.lab, d.a, d.b, rd); rows.push(`${L}: r<sub>d</sub> = ${fr('nV<sub>T</sub>', 'I<sub>D</sub>')} = ${fr(unit(n * VT0, 'V'), unit(I, 'A'))} = <b>${unit(rd, 'Ω')}</b>`); return; }
    if (d.t === 'Q'){ if (r.st === 'off'){ rows.push(`${L} is cut off: an open circuit, no gain.`); warn.push(d.lab); return; } if (r.st === 'sat'){ warn.push(d.lab); R(d.id + .1, 'rπ_' + d.lab, d.b, d.e, VT0 / Math.max(r.ib, 1e-12)); R(d.id + .2, 'rce_' + d.lab, d.c, d.e, .1 * VT0 / Math.max(r.ic, 1e-12)); rows.push(`${L} is saturated: collector and emitter are nearly shorted, so it does not amplify.`); return; }
      const gm = r.ic / VT0, rp = d.beta / gm, A = va(d.id); R(d.id + .1, 'rπ_' + d.lab, d.b, d.e, rp); GV(d.id + .2, 'gm_' + d.lab, d.c, d.e, d.b, d.e, gm); rows.push(`${L}: g<sub>m</sub> = ${fr('I<sub>C</sub>', 'V<sub>T</sub>')} = ${fr(unit(r.ic, 'A'), unit(VT0, 'V'))} = <b>${unit(gm, 'S')}</b>, &nbsp; r<sub>π</sub> = ${fr('β', 'g<sub>m</sub>')} = <b>${unit(rp, 'Ω')}</b>, &nbsp; r<sub>e</sub> ≈ ${unit(1 / gm, 'Ω')}`); if (A > 0){ R(d.id + .3, 'ro_' + d.lab, d.c, d.e, A / r.ic); rows.push(`${L}: r<sub>o</sub> = V<sub>A</sub>/I<sub>C</sub> = <b>${unit(A / r.ic, 'Ω')}</b>`); } return; }
    if (r.st === 'off'){ rows.push(`${L} is cut off: an open circuit, no gain.`); warn.push(d.lab); return; } const s = d.pch ? -1 : 1, ov = r.vgs - s * d.vt, tri = r.st === 'tri', gm = 2 * d.K * (tri ? r.vds : ov), A = va(d.id); GV(d.id + .2, 'gm_' + d.lab, d.d, d.s, d.g, d.s, gm); rows.push(`${L}: g<sub>m</sub> = 2K${tri ? 'v<sub>DS</sub>' : '(v<sub>GS</sub> − V<sub>t</sub>)'} = 2 × ${unit(d.K, 'A/V²')} × ${unit(tri ? r.vds : ov, 'V')} = <b>${unit(gm, 'S')}</b>, the gate takes no current`); if (tri){ warn.push(d.lab); R(d.id + .3, 'rds_' + d.lab, d.d, d.s, 1 / (2 * d.K * Math.max(ov - r.vds, 1e-9))); rows.push(`${L} is in triode: r<sub>ds</sub> = 1/[2K(v<sub>ov</sub> − v<sub>DS</sub>)]`); } else if (A > 0){ R(d.id + .3, 'ro_' + d.lab, d.d, d.s, A / r.id); rows.push(`${L}: r<sub>o</sub> = V<sub>A</sub>/I<sub>D</sub> = <b>${unit(A / r.id, 'Ω')}</b>`); } });
  return {el, rows, warn, rd: dc.op.rd};
}
function ac(D, o = {}){
  const nl = (D.parts || []).some(p => X.NL[p.t]); let N = build(D, {all: true}), f = o.f > 0 ? o.f : 50, w = 2 * Math.PI * f, rms = o.rms !== false, ph = {};
  if (!ok(N)) return {html: err(N.msgs.join('<br>')), N};
  if (!N.el.length) return {html: '', N};
  (D.parts || []).forEach(p => { if (p.t === 'V' || p.t === 'I') ph[p.id] = isFinite(parseVal(p.ph)) ? parseVal(p.ph) : 0; });
  // a source with a sine amplitude enters with that amplitude; with diodes or transistors its DC value only sets the operating point
  const mag = new Map((D.parts || []).filter(p => p.t === 'V' || p.t === 'I').map(p => [p.id, p.wf === 'sin' || nl ? (isFinite(parseVal(p.amp)) ? parseVal(p.amp) : 0) / (rms ? Math.SQRT2 : 1) : null]));
  N.el.forEach(e => { if (mag.get(e.id) != null) e.val = mag.get(e.id); });
  let ss = null; if (nl){ ss = smallSignal(D, N); if (ss.err) return {html: err(ss.err), N}; N = variant(N, M => { M.nl = []; M.el = M.el.concat(ss.el); }); }
  const srcs = N.el.filter(e => (e.t === 'V' || e.t === 'I') && (!nl || e.val)), out = [], kind = rms ? 'rms' : 'peak';
  if (nl){ out.push(H('Operating point (DC)', note('Capacitors open, inductors short, the signal switched off:') + X.devTable(ss.rd)) + H('Small-signal model of each device', note('Around that point each device is a resistor and a controlled current source, V<sub>T</sub> = 25.7 mV. DC supplies become shorts (current supplies open).') + eqd(ss.rows.join('<br>')) + (ss.warn.length ? err(`${ss.warn.map(l => sub(l)).join(', ')} is not in the amplifying region.`) : '')));
    if (!srcs.length) return {html: out.join('') + note('Now give the input: tap a source and type its <b>signal amplitude</b>. Its DC value stays as the bias.'), N, ss}; }
  let sn = 0; const St = t => `Step ${++sn} — ${t}`;
  const time = (z, u) => { const pk = cx.abs(z) * (rms ? Math.SQRT2 : 1), d = cx.arg(z); return `${unit(pk, u)} cos(ωt${Math.abs(d) < 5e-3 ? '' : (d < 0 ? ` ${MINUS} ` : ' + ') + deg(Math.abs(d))})`; };
  out.push(H(St('Frequency and source phasors'), eqd(`ω = 2πf = 2π × ${unit(f, 'Hz')} = <b>${unit(w, 'rad/s')}</b>` + srcs.map(e => `<br>${sub(e.lab)} = <b>${pol(cx.pol(e.val, ph[e.id]), e.t === 'V' ? 'V' : 'A')}</b> ${kind} <span class="mut">⟷ ${time(cx.pol(e.val, ph[e.id]), e.t === 'V' ? 'V' : 'A')}</span>`).join('')) + note(`Magnitudes are ${rms ? 'RMS values (peak = √2 × RMS)' : 'peak values (RMS = peak / √2)'}. Set the phase of a source in its box.`)));
  const pas = N.el.filter(e => Zof(e, w)), T1 = N.el.filter(e => e.xf && e.xf.side === 1), rop = N.el.filter(e => e.t === 'OA' && e.gbw > 0);
  out.push(H(St('Impedance and admittance of every element'), eqd('Z<sub>R</sub> = R, &nbsp; Z<sub>L</sub> = jωL, &nbsp; Z<sub>C</sub> = 1/(jωC) = −j/(ωC), &nbsp; Y = 1/Z') + `<table class="t rt"><thead><tr><th>Element</th><th>Z</th><th>Y = 1/Z</th></tr></thead><tbody>${pas.map(e => { const Z = Zof(e, w); return `<tr><td>${sub(e.lab)}</td><td>${rect(Z, 'Ω')}</td><td>${rect(cx.div([1, 0], Z), 'S')}</td></tr>`; }).join('')}</tbody></table>`));
  if (T1.length) out.push(H('Transformer', eqd(T1.map(e => { const x = e.xf, q = N.el.find(z => z.id === x.mate), L = sub(x.lab); return x.ideal ? `${L} ideal, n = N<sub>1</sub>/N<sub>2</sub> = ${num(Math.abs(x.n))}${x.n < 0 ? ', dots opposite' : ''}: &nbsp; V<sub>1</sub> = ${num(x.n)} V<sub>2</sub>, &nbsp; I<sub>2</sub> = ${num(-x.n)} I<sub>1</sub>, &nbsp; a load Z on side 2 looks like n²Z = ${num(x.n * x.n)} Z from side 1` : `${L}: V<sub>1</sub> = jωL<sub>1</sub>I<sub>1</sub> + jωM I<sub>2</sub>, &nbsp; V<sub>2</sub> = jωM I<sub>1</sub> + jωL<sub>2</sub>I<sub>2</sub><br>ωL<sub>1</sub> = ${unit(w * e.val, 'Ω')}, ωL<sub>2</sub> = ${unit(w * q.val, 'Ω')}, M = k√(L<sub>1</sub>L<sub>2</sub>) = ${unit(x.M, 'H')}, ωM = ${unit(w * x.M, 'Ω')}`; }).join('<br>')) + note('Both currents are counted into the dotted (upper) ends.')));
  if (rop.length) out.push(H('Real op-amp', eqd(rop.map(e => { const A = f / e.gbw; return `${sub(e.lab)}: GBW = ${unit(e.gbw, 'Hz')}, open-loop gain at this frequency |A| ≈ GBW/f = <b>${num(Math.min(2e5, 1 / A))}</b>`; }).join('<br>')) + note('The virtual short is no longer exact: V<sub>+</sub> − V<sub>−</sub> = V<sub>o</sub>/A.')));
  if (!srcs.length){
    const {a, b} = N.term; if (a == null || b == null) return {html: out.join('') + note('No source: add one, or place terminals a and b to find the impedance between them.'), N};
    const T = variant(N, M => M.el.push({id: -5, t: 'I', lab: 'It', a: b, b: a, val: 1})), R = cmna(T, w, {}, b);
    if (!R) return {html: out.join('') + err('No path between a and b.'), N};
    const Z = cx.sub(R.v[a], R.v[b]); return {html: out.join('') + H(St('Equivalent impedance between a and b'), note('Send a 1 A ∠0° test current in at a: Z = V<sub>ab</sub> / 1 A. (For plain series and parallel parts: series Z add, parallel Y add.)') + eqd(`Z<sub>eq</sub> = <b>${rect(Z, 'Ω')}</b> = <b>${pol(Z, 'Ω')}</b><br>Y<sub>eq</sub> = ${rect(cx.div([1, 0], Z), 'S')}`)), Zeq: Z, N};
  }
  const R = cmna(N, w, ph); if (!R) return {html: out.join('') + err('The phasor equations have no unique solution (a floating part, or an ideal LC resonance exactly at this frequency).'), N};
  // nodal equations
  const ref = R.ref, {ord, nm} = nodeNames(N, ref), vn = k => k === ref ? '0' : `V<sub>${nm[k]}</sub>`, gp = [...Array(N.n).keys()], gf = k => gp[k] === k ? k : (gp[k] = gf(gp[k])), vs = N.el.filter(e => VT[e.t]);
  vs.forEach(e => { gp[gf(e.a)] = gf(e.b); });
  const gr = new Map(); [...Array(N.n).keys()].forEach(k => { const g = gf(k); if (!gr.has(g)) gr.set(g, []); gr.get(g).push(k); });
  const dep = e => `${num(e.k)}·${N.ctrls[e.cv].html}`, sval = e => e.t === 'V' ? pol(cx.pol(e.val, ph[e.id]), 'V') : e.t === 'I' ? pol(cx.pol(e.val, ph[e.id]), 'A') : dep(e); let s = '';
  for (const set of gr.values()){
    if (!set.includes(ref) && !N.el.some(e => e.t === 'OA' && set.includes(e.a))){
      const L = [], Rr = [];
      N.el.forEach(e => { const ia = set.includes(e.a), ib = set.includes(e.b); if (ia === ib) return; const n = ia ? e.a : e.b, m = ia ? e.b : e.a, Z = Zof(e, w);
        if (Z) L.push(fr(m === ref ? vn(n) : `${vn(n)} ${MINUS} ${vn(m)}`, rect(Z))); else if (e.xf) Rr.push(`${ib ? (Rr.length ? '+ ' : '') : MINUS + ' '}I<sub>${esc(e.lab)}</sub>`); else if (e.t === 'GV') Rr.push(`${ib ? (Rr.length ? '+ ' : '') : MINUS + ' '}${num(e.k)}(${vn(e.cp)} ${MINUS} ${vn(e.cn)})`); else if (IT[e.t]) Rr.push((ib ? (Rr.length ? '+ ' : '') : MINUS + ' ') + sval(e)); });
      s += note(`<b>${set.length > 1 ? 'Supernode (' + set.map(vn).join(', ') + ')' : 'Node ' + nm[set[0]]}</b> — KCL:`) + eqd(`${L.join(' + ') || '0'} = ${Rr.join(' ') || '0'}`);
    }
    vs.filter(e => set.includes(e.a)).forEach(e => { s += eqd(`${e.b === ref ? vn(e.a) : e.a === ref ? MINUS + vn(e.b) : `${vn(e.a)} ${MINUS} ${vn(e.b)}`} = ${sval(e)} <span class="mut">(${sub(e.lab)})</span>`); });
  }
  N.el.filter(e => e.t === 'OA').forEach(e => { s += eqd(e.gbw > 0 ? `${vn(e.p)} ${MINUS} ${vn(e.n)} = ${vn(e.a)}/A <span class="mut">(${sub(e.lab)}, finite gain)</span>` : `${vn(e.p)} = ${vn(e.n)} <span class="mut">(virtual short, ${sub(e.lab)})</span>`); });
  if (T1.length) s += note('plus the two transformer equations above.');
  N.ctrls.forEach(q => { const d = q.c.b === ref ? vn(q.c.a) : q.c.a === ref ? MINUS + vn(q.c.b) : `${vn(q.c.a)} ${MINUS} ${vn(q.c.b)}`; s += eqd(`${q.html} = ${q.kind === 'v' ? d : fr(d, num(q.c.val))}`); });
  out.push(H(St('Nodal equations with phasors'), note('Exactly the DC method, with impedances in place of resistances:') + s));
  out.push(H(St('Node voltages'), eqd(ord.map(k => `${vn(k)} = ${rect(R.v[k], 'V')} = <b>${pol(R.v[k], 'V')}</b> <span class="mut">⟷ ${time(R.v[k], 'V')}</span>`).join('<br>'))));
  if (nl || (rop.length && srcs.length === 1)){ const q = srcs[0], u = q.t === 'V' ? cx.pol(q.val, ph[q.id]) : null; if (srcs.length === 1 && u){ const g = k => cx.div(R.v[k], u); out.push(H('Gain from the input to every node', `<table class="t rt"><thead><tr><th>Node</th><th>V / ${sub(q.lab)}</th><th>in dB</th></tr></thead><tbody>${ord.map(k => { const z = g(k), m = cx.abs(z); return `<tr><td>${vn(k)}</td><td>${num(m)} ∠${deg(cx.arg(z))}</td><td>${m > 1e-9 ? num(20 * Math.log10(m), 3) + ' dB' : '—'}</td></tr>`; }).join('')}</tbody></table>` + note(`Input resistance seen by ${sub(q.lab)}: <b>${pol(cx.div(u, cx.sc(R.I[q.id], -1)), 'Ω')}</b>`))); } }
  const mh = acMesh(N, w, ph, R); if (mh) out.push(`<details><summary>The same circuit by mesh analysis</summary>${mh.html}</details>`);
  // element table + power
  const k2 = rms ? 1 : 0.5; let Ps = 0, Qs = 0, Pa = 0, Qa = 0;
  const pw = e => cx.sc(cx.mul(R.Vd[e.id], cx.conj(R.I[e.id])), k2);
  const rows = N.el.map(e => { const S = pw(e); if (srcs.includes(e) || DEP[e.t] || e.t === 'OA' || e.t === 'GV'){ Ps -= S[0]; Qs -= S[1]; } else { Pa += S[0]; Qa += S[1]; } return `<tr><td>${sub(e.lab)}</td><td>${pol(R.Vd[e.id], 'V')}</td><td>${pol(R.I[e.id], 'A')}</td></tr>`; }).join('');
  out.push(H(St('Voltage and current of every element'), `<table class="t rt"><thead><tr><th>Element</th><th>V<sub>ab</sub></th><th>I (a→b)</th></tr></thead><tbody>${rows}</tbody></table>`));
  const tiny = x => Math.abs(x) < 1e-9 * Math.max(1e-6, Math.abs(Ps), Math.abs(Qs)) ? 0 : x;
  const prow = N.el.map(e => { const S = pw(e); return `<tr><td>${sub(e.lab)}</td><td>${unit(tiny(S[0]), 'W')}</td><td>${unit(tiny(S[1]), 'var')}</td><td>${unit(cx.abs(S), 'VA')}</td></tr>`; }).join('');
  let pf = NaN;
  let ptxt = eqd(`S = ${rms ? '' : '½ '}V·I* = P + jQ &nbsp; (I* = conjugate of I)`) + `<table class="t rt"><thead><tr><th>Element</th><th>P</th><th>Q</th><th>|S|</th></tr></thead><tbody>${prow}</tbody></table>` + note(`Positive = absorbed. Check: ΣP supplied ${unit(tiny(Ps), 'W')} = ΣP absorbed ${unit(tiny(Pa), 'W')}, ΣQ supplied ${unit(tiny(Qs), 'var')} = ΣQ absorbed ${unit(tiny(Qa), 'var')} ✓`);
  if (srcs.length === 1){ const S = cx.sc(pw(srcs[0]), -1); pf = cx.abs(S) ? S[0] / cx.abs(S) : NaN; const Z = srcs[0].t === 'V' ? cx.div(R.Vd[srcs[0].id], cx.sc(R.I[srcs[0].id], -1)) : cx.div(cx.sc(R.Vd[srcs[0].id], -1), R.I[srcs[0].id]);
    ptxt += Z.every(isFinite) && isFinite(pf) ? note('Seen by the source:') + eqd(`Z = V/I = ${rect(Z, 'Ω')} = <b>${pol(Z, 'Ω')}</b><br>power factor = cos θ = ${fr('P', '|S|')} = <b>${num(pf)}</b> ${Math.abs(S[1]) < 1e-9 * cx.abs(S) ? '(unity)' : S[1] > 0 ? 'lagging (inductive)' : 'leading (capacitive)'}`) : note('No current flows from the source (an open switch or an open branch), so the impedance it sees is infinite and there is no power factor.'); }
  if (!nl) out.push(H(St('Power and power factor'), ptxt)); else pf = NaN;
  const tg = o.target ? N.el.find(e => e.id === o.target) : null;
  if (tg){ const pts = []; for (let k = 0; k <= 160; k++){ const q = f * 10 ** (-2 + 4 * k / 160), r = cmna(N, 2 * Math.PI * q, ph, ref); if (r) pts.push({f: q, z: r.Vd[tg.id]}); }
    if (pts.length > 5){ const pk = pts.reduce((a, b) => cx.abs(b.z) > cx.abs(a.z) ? b : a); out.push(H(`Frequency response of the voltage across ${sub(tg.lab)}`, `<div class="eqvs"><div>${bodeSVG(pts, f, 'V', 'V ' + esc(tg.lab))}<div class="mut">Largest near ${unit(pk.f, 'Hz', 3)}. The dashed line is the present frequency.</div></div></div>`)); } }
  else out.push(note('Tap an element in the drawing to plot its voltage against frequency.'));
  return {html: out.join(''), N, R, ref, nm, ac: true, pf, rows: ord.map(k => [`V<sub>${nm[k]}</sub>`, pol(R.v[k], 'V')])};
}

// ====================================================================================
// SECOND-ORDER TRANSIENT: two storage elements. State x = (v_C or i_L of each), x' = A·x + b
// ====================================================================================
function curves(L, T, marks = []){ // L: [{f(t), u, lab, c}]
  const W = 330, one = L.map(q => { const n = 240, v = []; for (let k = 0; k <= n; k++) v.push(q.f(T * k / n)); return v; }), g = L.map((q, i) => { const lo = Math.min(0, ...one[i]), hi = Math.max(0, ...one[i]); return {lo, hi: hi === lo ? lo + 1 : hi}; }), h = 96;
  return `<svg class="eqv tplot" viewBox="0 0 ${W} ${L.length * (h + 18) + 18}">` + L.map((q, i) => { const t0 = 8 + i * (h + 18), X0 = k => 52 + (W - 62) * k / 240, Y = v => t0 + h * (g[i].hi - v) / (g[i].hi - g[i].lo);
    return `<path d="M52 ${t0}V${t0 + h}M52 ${Y(0)}H${W - 10}" style="fill:none"/><path class="cv" d="${one[i].map((v, k) => (k ? 'L' : 'M') + X0(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('')}" style="fill:none;stroke:var(${i ? '--g1' : '--acc'});stroke-width:2.2"/>` +
      marks.map(m => `<path d="M${52 + (W - 62) * m / T} ${t0}V${t0 + h}" style="fill:none;stroke-dasharray:3 4;opacity:.7"/>`).join('') + `<text x="48" y="${Y(g[i].hi) + 8}" text-anchor="end">${unit(g[i].hi, q.u, 3)}</text>${g[i].lo < 0 ? `<text x="48" y="${Y(g[i].lo)}" text-anchor="end">${unit(g[i].lo, q.u, 3)}</text>` : ''}<text x="58" y="${t0 + 9}">${q.lab}</text>`; }).join('') +
    [0, 1, 2, 3, 4].map(k => `<text x="${52 + (W - 62) * k / 4}" y="${L.length * (h + 18) + 12}" text-anchor="middle">${unit(T * k / 4, 's', 2)}</text>`).join('') + '</svg>';
}
const toggle = (D, f) => ({parts: D.parts.map(p => p.t === 'SW' && f(p) ? Object.assign({}, p, {closed: !p.closed}) : p), wires: D.wires || []});
function second(D, o = {}){
  const parts = D.parts || [], sto = parts.filter(p => p.t === 'C' || p.t === 'L'), out = [];
  if (parts.some(p => X.NL[p.t])) return {html: err('A formula for x(t) exists only for linear circuits. With diodes or transistors open the <b>Time simulation</b> tab.')};
  for (const p of sto) if (!(parseVal(p.val) > 0)) return {html: err(`${sub(p.lab)}: enter a positive value.`)};
  const xs = p => `${p.t === 'C' ? 'v' : 'i'}<sub>${esc(p.lab)}</sub>`, u = p => p.t === 'C' ? 'V' : 'A', val = p => parseVal(p.val), tog = parts.filter(p => p.t === 'SW' && p.tog), after = toggle(D, p => p.tog);
  let sn = 0; const St = t => `Step ${++sn} — ${t}`;
  out.push(note(tog.length ? `At t = 0: ${tog.map(p => `${sub(p.lab || 'S')} ${p.closed ? 'opens' : 'closes'}`).join(', ')}.` : 'No switch changes at t = 0: the circuit starts from the initial values given in the C and L boxes.') + note('Two storage elements ⟹ a <b>second-order</b> circuit.'));
  // initial values
  const seeds = sto.flatMap(pinsOf), {x0, assumed, bad} = initial(D, sto, seeds);
  if (bad) return {html: out.join('') + err(`Could not find ${xs(bad)}(0): the circuit before t = 0 has no unique DC solution. Type the initial value in its box.`)};
  out.push(H(St('Initial values'), note('Before t = 0 the circuit is in DC steady state (C open, L short), and neither a capacitor voltage nor an inductor current can jump:') + eqd(sto.map((p, i) => `${xs(p)}(0<sup>+</sup>) = <b>${unit(x0[i], u(p))}</b>${assumed.includes(p) ? ' <span class="mut">(no source connected before t = 0)</span>' : ''}`).join('<br>'))));
  // state matrix by replacing C → V source and L → I source
  const Na = build(prune(after, seeds), {all: true}); if (!ok(Na)) return {html: out.join('') + err(Na.msgs.join('<br>'))};
  const at = stateOf(Na, sto, val);
  const b = at([0, 0], true), c1 = at([1, 0], false), c2 = at([0, 1], false);
  if (!b || !c1 || !c2) return {html: out.join('') + err('After t = 0 the two storage elements are not independent (two capacitors in parallel or with a source in one loop, or two inductors in series), or an inductor is left with no path. Combine them first, or keep a path for the inductor current.')};
  const A = [[c1[0], c2[0]], [c1[1], c2[1]]], tr = A[0][0] + A[1][1], dt = A[0][0] * A[1][1] - A[0][1] * A[1][0], al = -tr / 2, scale = Math.max(Math.abs(tr) ** 2, Math.abs(A[0][1] * A[1][0]), 1e-300);
  if (Math.abs(dt) < 1e-10 * scale) return {html: out.join('') + err('One natural frequency is zero: part of the energy has nowhere to go, so the circuit does not settle to a single final state.')};
  const xi = [-(A[1][1] * b[0] - A[0][1] * b[1]) / dt, -(A[0][0] * b[1] - A[1][0] * b[0]) / dt], d0 = [0, 1].map(i => A[i][0] * x0[0] + A[i][1] * x0[1] + b[i]);
  out.push(H(St('Final values'), note('As t → ∞: C open and L short again, after the switching:') + eqd(sto.map((p, i) => `${xs(p)}(∞) = <b>${unit(xi[i], u(p))}</b>`).join('<br>'))));
  const w0 = Math.sqrt(Math.max(dt, 0)), ze = al / w0, C = sto.find(p => p.t === 'C'), L = sto.find(p => p.t === 'L'), ci = sto.indexOf(C), li = sto.indexOf(L);
  let topo = ''; if (C && L){ const LC = 1 / (val(L) * val(C)), sel = Math.abs(dt - LC) < 1e-6 * LC;
    if (sel && Math.abs(A[ci][ci]) < 1e-9 * w0) topo = eqd(`Series RLC: α = ${fr('R', '2L')} = ${fr(unit(-A[li][li] * val(L), 'Ω'), '2 × ' + unit(val(L), 'H'))}, &nbsp; ω<sub>0</sub> = ${fr('1', '√(LC)')}`);
    else if (sel && Math.abs(A[li][li]) < 1e-9 * w0) topo = eqd(`Parallel RLC: α = ${fr('1', '2RC')}${A[ci][ci] ? ` = ${fr('1', `2 × ${unit(-1 / (A[ci][ci] * val(C)), 'Ω')} × ${unit(val(C), 'F')}`)}` : ''}, &nbsp; ω<sub>0</sub> = ${fr('1', '√(LC)')}`); }
  if (!topo) topo = note('Not a plain series or parallel RLC. Writing KCL/KVL for the two state variables gives x′ = A·x + b with') + eqd(`A = [ ${num(A[0][0])}, ${num(A[0][1])} ; ${num(A[1][0])}, ${num(A[1][1])} ], &nbsp; 2α = −(sum of the diagonal), &nbsp; ω<sub>0</sub>² = det A`);
  const disc = al * al - dt, typ = Math.abs(disc) < 1e-7 * Math.max(al * al, dt) ? 'critical' : disc > 0 ? 'over' : 'under', nmT = {critical: 'critically damped', over: 'overdamped', under: al < 1e-9 * w0 ? 'undamped' : 'underdamped'}[typ];
  let s1, s2, wd; if (typ === 'over'){ s1 = -al + Math.sqrt(disc); s2 = -al - Math.sqrt(disc); if (al > 0) s1 = dt / s2; } if (typ === 'under') wd = Math.sqrt(-disc);
  out.push(H(St('Characteristic equation'), topo + eqd(`s² + 2αs + ω<sub>0</sub>² = 0<br>α = <b>${num(al)} s⁻¹</b>, &nbsp; ω<sub>0</sub> = <b>${num(w0)} rad/s</b>, &nbsp; ζ = ${fr('α', 'ω<sub>0</sub>')} = <b>${num(ze)}</b><br>s = −α ± √(α² − ω<sub>0</sub>²) = ${typ === 'under' ? `${num(-al)} ± j${num(wd)}` : typ === 'over' ? `${num(s1)}, ${num(s2)}` : `${num(-al)} (double)`}`) +
    note(`ζ ${typ === 'over' ? '&gt; 1' : typ === 'critical' ? '= 1' : '&lt; 1'} ⟹ the response is <b>${nmT}</b>.`) + (al < -1e-9 ? err('α is negative (dependent sources feed energy in): the response grows without limit.') : '')));
  const sg = (v, first) => (v < 0 ? (first ? MINUS : ` ${MINUS} `) : first ? '' : ' + ') + num(Math.abs(v)), ex = k => `e<sup>${num(k)}t</sup>`, fs = [], lines = [], co = [];
  sto.forEach((p, i) => { const B = x0[i] - xi[i], d = d0[i];
    if (typ === 'under'){ const q = (d + al * B) / wd; co.push([B, q]); fs.push(t => xi[i] + Math.exp(-al * t) * (B * Math.cos(wd * t) + q * Math.sin(wd * t))); lines.push(`${xs(p)}(t) = <b>${num(xi[i])} + ${ex(-al)}(${sg(B, true)} cos ${num(wd)}t${sg(q)} sin ${num(wd)}t)</b> ${u(p)}`); }
    else if (typ === 'over'){ const a1 = (d - s2 * B) / (s1 - s2), a2 = B - a1; co.push([a1, a2]); fs.push(t => xi[i] + a1 * Math.exp(s1 * t) + a2 * Math.exp(s2 * t)); lines.push(`${xs(p)}(t) = <b>${num(xi[i])}${sg(a1)} ${ex(s1)}${sg(a2)} ${ex(s2)}</b> ${u(p)}`); }
    else { const q = d + al * B; co.push([B, q]); fs.push(t => xi[i] + (B + q * t) * Math.exp(-al * t)); lines.push(`${xs(p)}(t) = <b>${num(xi[i])} + (${sg(B, true)}${sg(q)} t)${ex(-al)}</b> ${u(p)}`); } });
  const slow = typ === 'over' ? Math.abs(s1) : al > 1e-9 * w0 ? al : w0 / 4, T = 6 / slow;
  out.push(H(St('Constants from the initial conditions'), note(`The form is x(t) = x(∞) + ${typ === 'under' ? 'e<sup>−αt</sup>(B₁ cos ω<sub>d</sub>t + B₂ sin ω<sub>d</sub>t), ω<sub>d</sub> = √(ω<sub>0</sub>² − α²)' : typ === 'over' ? 'A₁e<sup>s₁t</sup> + A₂e<sup>s₂t</sup>' : '(D₁ + D₂t)e<sup>−αt</sup>'}. The two constants come from x(0) and the slope x′(0), where C·v<sub>C</sub>′ = i<sub>C</sub> and L·i<sub>L</sub>′ = v<sub>L</sub>:`) + eqd(sto.map((p, i) => `${xs(p)}′(0<sup>+</sup>) = ${p.t === 'C' ? fr('i<sub>C</sub>(0<sup>+</sup>)', 'C') : fr('v<sub>L</sub>(0<sup>+</sup>)', 'L')} = ${unit(d0[i], u(p) + '/s')}`).join('<br>'))));
  out.push(H(St('Response for t > 0'), eqd(lines.join('<br>')) + `<div class="eqvs"><div>${curves(sto.map((p, i) => ({f: fs[i], u: u(p), lab: xs(p).replace(/<[^>]+>/g, '')})), T)}</div></div>`));
  return {html: out.join(''), order: 2, al, w0, ze, wd, s1, s2, typ, nmT, x0, xi, ids: sto.map(p => p.id), T, at: t => sto.map((p, i) => ({id: p.id, v: fs[i](t), u: u(p), lab: xs(p).replace(/<[^>]+>/g, '')})), lines};
}
// ---------- three or more storage elements: state equations, natural frequencies, constants ----------
const I0 = [0, 0], I1 = [1, 0];
const matmul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((t, x, k) => t + x * B[k][j], 0)));
function expm(A, t){ let M = A.map(r => r.map(x => x * t)), k = 0; const nr = Math.max(...M.map(r => r.reduce((a, x) => a + Math.abs(x), 0))); while (nr / 2 ** k > .25) k++; M = M.map(r => r.map(x => x / 2 ** k)); let S = M.map((_, i) => M.map((_, j) => i === j ? 1 : 0)), P = S; for (let i = 1; i < 16; i++){ P = matmul(P, M).map(r => r.map(x => x / i)); S = S.map((r, a) => r.map((x, b) => x + P[a][b])); } for (; k > 0; k--) S = matmul(S, S); return S; }
/* x′ = A x, x(0) = y → for every state the terms [{s: [σ, ω], k: complex constants of 1, t, t²…}]; null when no stable formula was found */
function modes(A, y){
  const n = A.length, L = eigs(A); if (!L) return null; const big = Math.max(...L.map(cx.abs), 1e-300); L.forEach(z => { if (Math.abs(z[1]) < 1e-9 * big && Math.abs(z[1]) < 1e-6 * Math.abs(z[0])) z[1] = 0; if (Math.abs(z[0]) < 1e-11 * big) z[0] = 0; });
  // equal ones are grouped
  const G = []; L.sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(z => { const g = G.find(q => cx.abs(cx.sub(q.s, z)) < 1e-5 * Math.max(cx.abs(z), 1e-12 * big)); if (g){ g.s = cx.sc(cx.add(cx.sc(g.s, g.m), z), 1 / (g.m + 1)); g.m++; } else G.push({s: z.slice(), m: 1}); });
  const T0 = 1 / big, good = F => [.3, 1, 3, 12, 60].every(q => { const t = q * T0 * (q > 5 ? Math.min(1e3, big / Math.max(1e-9 * big, Math.min(...G.map(g => cx.abs(g.s))))) / 20 : 1), E = expm(A, t), w = E.map(r => r.reduce((a, x, k) => a + x * y[k], 0)), sc = Math.max(...y.map(Math.abs), 1e-300); return w.every((x, i) => Math.abs(x - F(i, t)) < 1e-5 * sc); });
  const val = K => (i, t) => { let v = 0; G.forEach((g, j) => { const e = Math.exp(g.s[0] * t), c = Math.cos(g.s[1] * t), s = Math.sin(g.s[1] * t); for (let p = 0; p < g.m; p++){ const k = K[i][j][p]; if (k) v += (k[0] * c - k[1] * s) * e * t ** p; } }); return v; };
  // eigenvectors by inverse iteration
  const V = [], own = []; G.forEach((g, j) => { const B = []; for (let m = 0; m < g.m; m++){ let w = y.map((_, i) => [Math.cos(1 + 3 * i + 7 * m), Math.sin(2 + i * m)]); const M = A.map((r, i) => r.map((x, k) => i === k ? cx.sub([x, 0], cx.add(g.s, [1e-9 * Math.max(cx.abs(g.s), 1e-6 * big), 0])) : [x, 0])); for (let it = 0; it < 4 && w; it++){ w = cgauss(M, w); if (w){ for (const q of B){ let z = I0; w.forEach((x, i) => { z = cx.add(z, cx.mul(cx.conj(q[i]), x)); }); w = w.map((x, i) => cx.sub(x, cx.mul(z, q[i]))); } const l = Math.hypot(...w.map(cx.abs)); w = w.map(x => cx.sc(x, 1 / l)); } } if (w){ B.push(w); V.push(w); own.push(j); } } });
  if (V.length === n){ const c = cgauss(y.map((_, i) => V.map(v => v[i])), y.map(x => [x, 0])); if (c){ const K = y.map((_, i) => G.map((g, j) => { let z = I0; V.forEach((v, q) => { if (own[q] === j) z = cx.add(z, cx.mul(c[q], v[i])); }); return [z]; })); if (good(val(K))) return {G, K, f: val(K)}; } }
  // equal frequencies that need t·e^(st): the constants from x(0), x′(0), x″(0), … (time measured in 1/|s|max)
  const Y = [y]; for (let k = 1; k < n; k++) Y.push(A.map(r => r.reduce((a, x, i) => a + x * Y[k - 1][i], 0) / big)); const cols = G.flatMap((g, j) => Array.from({length: g.m}, (_, p) => ({j, p}))), pw = (z, k) => { let r = I1; for (let i = 0; i < k; i++) r = cx.mul(r, z); return r; }, ff = (k, p) => { let r = 1; for (let i = 0; i < p; i++) r *= k - i; return r; };
  const M = Y.map((_, k) => cols.map(({j, p}) => k < p ? I0 : cx.sc(pw(cx.sc(G[j].s, 1 / big), k - p), ff(k, p)))), K = y.map((_, i) => { const c = cgauss(M, Y.map(q => [q[i], 0])); return c && G.map((g, j) => cols.map((q, t) => q.j === j ? cx.sc(c[t], big ** q.p) : null).filter(Boolean)); }); if (K.some(k => !k)) return null; return good(val(K)) ? {G, K, f: val(K)} : null;
}
function nth(D, o = {}){
  const parts = D.parts || [], sto = parts.filter(p => p.t === 'C' || p.t === 'L'), n = sto.length, out = [];
  if (parts.some(p => X.NL[p.t])) return {html: err('A formula for x(t) exists only for linear circuits. With diodes or transistors open the <b>Time simulation</b> tab.')};
  for (const p of sto) if (!(parseVal(p.val) > 0)) return {html: err(`${sub(p.lab)}: enter a positive value.`)};
  const xs = p => `${p.t === 'C' ? 'v' : 'i'}<sub>${esc(p.lab)}</sub>`, u = p => p.t === 'C' ? 'V' : 'A', val = p => parseVal(p.val), tog = parts.filter(p => p.t === 'SW' && p.tog), after = toggle(D, p => p.tog); let sn = 0; const St = t => `Step ${++sn} — ${t}`, plain = p => xs(p).replace(/<[^>]+>/g, '');
  out.push(note(tog.length ? `At t = 0: ${tog.map(p => `${sub(p.lab || 'S')} ${p.closed ? 'opens' : 'closes'}`).join(', ')}.` : 'No switch changes at t = 0: the circuit starts from the initial values given in the C and L boxes.') + note(`${n} storage elements ⟹ a circuit of <b>order ${n}</b> (if they are independent). The state variables are the capacitor voltages and the inductor currents.`));
  const seeds = sto.flatMap(pinsOf), I = initial(D, sto, seeds), x0 = I.x0; if (I.bad) return {html: out.join('') + err(`Could not find ${xs(I.bad)}(0): the circuit before t = 0 has no unique DC solution. Type the initial value in its box.`)};
  out.push(H(St('Initial values'), note('Before t = 0 the circuit is in DC steady state (C open, L short); capacitor voltages and inductor currents cannot jump:') + eqd(sto.map((p, i) => `${xs(p)}(0<sup>+</sup>) = <b>${unit(x0[i], u(p))}</b>${I.assumed.includes(p) ? ' <span class="mut">(no source connected before t = 0)</span>' : ''}`).join('<br>'))));
  const Na = build(prune(after, seeds), {all: true}); if (!ok(Na)) return {html: out.join('') + err(Na.msgs.join('<br>'))};
  const at = stateOf(Na, sto, val), un = i => sto.map((_, k) => k === i ? 1 : 0), b = at(sto.map(() => 0), true), cols = sto.map((_, i) => at(un(i), false));
  if (!b || cols.some(c => !c)) return {html: out.join('') + err('After t = 0 the storage elements are not all independent (capacitors in one loop with each other or with a source, or inductors that meet at one point with nothing else), or an inductor is left with no path. Combine those first, or keep a path for the inductor current.')};
  const A = sto.map((_, i) => cols.map(c => c[i])), sg = (v, first) => (v < 0 ? (first ? MINUS : ` ${MINUS} `) : first ? '' : ' + ') + num(Math.abs(v)), scr = A.map(r => Math.max(...r.map(Math.abs)));
  const row = (r, c, i) => { let t = ''; r.forEach((a, k) => { if (Math.abs(a) > 1e-12 * scr[i]) t += sg(a, !t) + ' ' + xs(sto[k]); }); if (c) t += sg(c, !t); return t || '0'; };
  out.push(H(St('State equations'), note('Put a source v<sub>C</sub> in place of each capacitor and i<sub>L</sub> in place of each inductor, and solve the resistive circuit that is left (nodal). Then C·v<sub>C</sub>′ = i<sub>C</sub> and L·i<sub>L</sub>′ = v<sub>L</sub>:') + eqd(sto.map((p, i) => `${xs(p)}′ = ${p.t === 'C' ? fr('i<sub>C</sub>', sub(p.lab)) : fr('v<sub>L</sub>', sub(p.lab))} = ${row(A[i], b[i], i)}`).join('<br>')) + note('In matrix form x′ = A·x + b.')));
  // energy coordinates: x·√C, x·√L. They balance the matrix (an RC or RL network becomes symmetric)
  const w = sto.map(p => Math.sqrt(val(p))), Ab = A.map((r, i) => r.map((a, j) => a * w[i] / w[j])), sc = Math.max(...Ab.flat().map(Math.abs), 1e-300), xb = gauss(Ab.map(r => r.map(a => a / sc)), b.map((q, i) => -q * w[i] / sc)), L0 = eigs(Ab.map(r => r.map(a => a / sc)));
  if (!xb || !L0 || xb.some(z => !isFinite(z)) || L0.some(z => cx.abs(z) < 1e-12)) return {html: out.join('') + err('One natural frequency is zero: part of the energy has nowhere to go (for example a capacitor with no path to discharge), so the circuit does not settle to a single final state. The <b>Time simulation</b> tab still shows how it moves.')};
  const xi = xb.map((z, i) => z / w[i]).map((z, i) => Math.abs(z) < 1e-12 * Math.max(1e-12, ...xb.map((q, k) => Math.abs(q / w[k]))) ? 0 : z);
  out.push(H(St('Final values'), note('As t → ∞ nothing changes any more, x′ = 0, so A·x(∞) = −b (C open and L short again):') + eqd(sto.map((p, i) => `${xs(p)}(∞) = <b>${unit(xi[i], u(p))}</b>`).join('<br>'))));
  const As = Ab.map(r => r.map(a => a / sc)), R = modes(As, x0.map((x, i) => (x - xi[i]) * w[i])); if (!R) return {html: out.join('') + err('Some natural frequencies are so close to each other that no trustworthy formula can be written. The <b>Time simulation</b> tab shows the response.')};
  let P = [I1]; R.G.forEach(g => { for (let m = 0; m < g.m; m++){ const q = P.concat([I0]); P.forEach((c, i) => { q[i + 1] = cx.sub(q[i + 1], cx.mul(c, cx.sc(g.s, sc))); }); P = q; } }); const pc = P.map(z => z[0]), sup = k => k > 1 ? `s<sup>${k}</sup>` : k ? 's' : '';
  const grp = R.G.map((g, j) => ({j, s: g.s[0] * sc, w: g.s[1] * sc, m: g.m})).filter(g => g.w >= 0).sort((a, c) => c.s - a.s), nm = g => (g.w ? `${num(g.s)} ± j${num(g.w)}` : num(g.s)) + (g.m > 1 ? ` (×${g.m})` : ''), grows = grp.some(g => g.s > 1e-9 * sc);
  out.push(H(St('Characteristic equation'), eqd(`det(sI − A) = ${pc.map((c, i) => i && !c ? '' : i ? sg(c) + ' ' + sup(n - i) : sup(n)).join('')} = 0`) + `<table class="t rt"><thead><tr><th>natural frequency s (1/s)</th><th>what it does</th></tr></thead><tbody>${grp.map(g => `<tr><td><b>${nm(g)}</b></td><td>${g.w ? `oscillates at ω = ${num(g.w)} rad/s (${unit(g.w / 2 / Math.PI, 'Hz')})${g.s < 0 ? `, dies out with τ = ${unit(-1 / g.s, 's')}` : ''}` : `${g.s < 0 ? 'dies out' : 'grows'} with τ = ${unit(Math.abs(1 / g.s), 's')}`}</td></tr>`).join('')}</tbody></table>` + (grows ? err('A natural frequency has a positive real part (dependent sources feed energy in): the response grows without limit.') : '')));
  const ex = k => k ? `e<sup>${num(k)}t</sup>` : '', tp = p => p ? (p > 1 ? ` t<sup>${p}</sup>` : ' t') : '', lines = sto.map((p, i) => { let t = num(xi[i]); const big = Math.max(...R.K[i].flat().map(cx.abs), 1e-300); grp.forEach(g => { for (let q = 0; q < g.m; q++){ const z = R.K[i][g.j][q]; if (!z) continue; const f = sc ** q / w[i], tiny = Math.abs(z[0]) + Math.abs(z[1]) < 1e-9 * big; if (tiny) continue; if (!g.w) t += `${sg(z[0] * f)}${tp(q)} ${ex(g.s)}`; else { const B = 2 * z[0] * f, C = -2 * z[1] * f, sm = 1e-9 * (Math.abs(B) + Math.abs(C)); t += ` + ${tp(q)}${ex(g.s)}(${[Math.abs(B) > sm ? [B, `cos ${num(g.w)}t`] : 0, Math.abs(C) > sm ? [C, `sin ${num(g.w)}t`] : 0].filter(Boolean).map(([c, h], k) => sg(c, !k) + ' ' + h).join('')})`; } } }); return `${xs(p)}(t) = <b>${t}</b> ${u(p)}`; });
  const fs = sto.map((_, i) => t => xi[i] + R.f(i, t * sc) / w[i]), slow = Math.min(...grp.map(g => Math.abs(g.s) > 1e-9 * sc ? Math.abs(g.s) : g.w / 6)), T = 6 / slow;
  out.push(H(St('Constants from the initial conditions'), note(`Each response is its final value plus one term for every natural frequency${grp.some(g => g.m > 1) ? ' (an equal pair may bring t·e<sup>st</sup>)' : ''}. The ${n} constants of each line come from x(0) and the slopes x′(0), x″(0), … = A·x(0) + b and so on; in matrix form, from the eigenvectors of A. The slopes at the start:`) + eqd(sto.map((p, i) => `${xs(p)}′(0<sup>+</sup>) = ${unit(A[i].reduce((t, a, k) => t + a * x0[k], b[i]), u(p) + '/s')}`).join('<br>')) + note('The result was checked against the matrix exponential e<sup>At</sup>.')));
  out.push(H(St('Response for t > 0'), eqd(lines.join('<br>')) + `<div class="eqvs">${['C', 'L'].map(k => { const L = sto.map((p, i) => ({p, i})).filter(q => q.p.t === k); return L.length ? `<div>${curves(L.map(({p, i}) => ({f: fs[i], u: u(p), lab: plain(p)})), T)}</div>` : ''; }).join('')}</div>`));
  return {html: out.join(''), order: n, x0, xi, s: grp.map(g => ({s: g.s, w: g.w, m: g.m, txt: nm(g)})), ids: sto.map(p => p.id), T, at: t => sto.map((p, i) => ({id: p.id, v: fs[i](t), u: u(p), lab: plain(p)})), lines};
}
// the values at t = 0+: typed in, or from the DC steady state before; and x′ for given states
function initial(D, sto, seeds){
  const N0 = build(prune({parts: D.parts || [], wires: D.wires || []}, seeds)), R0 = ok(N0) ? mna(N0) : null, s0 = R0 ? storage(N0, R0) : [], hot = N0.el.some(e => e.t === 'V' || e.t === 'I'), assumed = [];
  const x0 = sto.map(p => { const g = p.ic != null && String(p.ic).trim() !== '' ? parseVal(p.ic) : NaN; if (isFinite(g)) return g; const q = s0.find(r => r.s.id === p.id), v = q ? (p.t === 'C' ? q.v : q.i) : NaN; if (isFinite(v)) return v; if (!hot || (q && q.s.t === 'C' && (q.s.a == null || q.s.b == null))){ assumed.push(p); return 0; } return NaN; }), k = x0.findIndex(v => !isFinite(v));
  return {x0, assumed, bad: k >= 0 ? sto[k] : null}; }
const stateOf = (Na, sto, val) => (x, on) => { const M = variant(Na, q => { q.el = q.el.map(e => { const i = sto.findIndex(p => p.id === e.id); return i < 0 ? (on || !{V: 1, I: 1}[e.t] ? e : Object.assign(e, {val: 0})) : Object.assign(e, {t: sto[i].t === 'C' ? 'V' : 'I', val: x[i]}); }); }), R = mna(M); return R && sto.map(p => p.t === 'C' ? R.I[p.id] / val(p) : R.Vd[p.id] / val(p)); };
// first or second order, then every later switching instant (a switch may change again at t₂)
const first = X.transient;
function transient(D, o = {}){
  const sto = (D.parts || []).filter(p => p.t === 'C' || p.t === 'L');
  if ((D.parts || []).some(p => p.t === 'XF')) return {html: err('With a transformer open the <b>Time simulation</b> tab: this one writes formulas for circuits of resistors, sources, capacitors and inductors.')};
  if (sto.length > 12) return {html: err('A formula with more than 12 terms is not readable. Open the <b>Time simulation</b> tab, which takes any number of capacitors and inductors.')};
  if ((D.parts || []).some(p => (p.t === 'V' || p.t === 'I') && p.wf && p.wf !== 'dc')) return {html: err('A source here changes with time. Open the <b>Time simulation</b> tab, or set the source to constant.')};
  const one = (d, op) => { if (sto.length > 2) return nth(d, op); if (sto.length === 2) return second(d, op); const r = first(d, op); if (isFinite(r.tau)){ const p = sto[0]; r.T = 5 * r.tau; r.at = t => [{id: p.id, v: r.xi + r.B * Math.exp(-t / r.tau), u: p.t === 'C' ? 'V' : 'A', lab: r.xs.replace(/<[^>]+>/g, '')}]; } return r; };
  const r = one(D, o), t2 = p => p.t === 'SW' ? parseVal(p.t2) : NaN, times = [...new Set((D.parts || []).map(t2).filter(t => t > 0))].sort((a, b) => a - b);
  if (!times.length || !r.at) return r;
  let cur = toggle(D, p => p.tog), t0 = 0, last = r, html = r.html; const ph = [{t0: 0, r}];
  for (const t of times){
    const x = last.at(t - t0), sw = cur.parts.filter(p => t2(p) === t);
    const d = {parts: cur.parts.map(p => { const q = x.find(z => z.id === p.id); return q ? Object.assign({}, p, {ic: String(q.v)}) : p.t === 'SW' ? Object.assign({}, p, {tog: t2(p) === t}) : p; }), wires: cur.wires};
    const n = one(d, o);
    html += `<div class="phase">${H(`Next event at t = ${unit(t, 's')}`, note(`${sw.map(p => `${sub(p.lab)} ${p.closed ? 'opens' : 'closes'}`).join(', ')}. The values reached at that instant start the new phase: ${x.map(q => `${q.lab} = <b>${unit(q.v, q.u)}</b>`).join(', ')}. Below, t is counted from this event (t′ = t ${MINUS} ${unit(t, 's')}).`))}${n.html}</div>`;
    if (!n.at) return Object.assign({}, r, {html}); ph.push({t0: t, r: n}); last = n; t0 = t; cur = toggle({parts: d.parts, wires: d.wires}, p => p.tog);
  }
  const at = t => { const k = ph.filter(q => q.t0 <= t).pop(); return k.r.at(t - k.t0); };
  html += H('The whole response', `<div class="eqvs"><div>${curves(r.at(0).map((q, i) => ({f: t => at(t)[i].v, u: q.u, lab: q.lab})), t0 + last.T, times)}<div class="mut">Dashed: the later switching instants.</div></div></div>`);
  return Object.assign({}, r, {html, at, phases: ph.length});
}

// ====================================================================================
// SOURCE TRANSFORMATION
// ====================================================================================
function sourceTransform(N, o = {}){
  if (!ok(N)) return {html: err(N.msgs.join('<br>'))};
  if (N.nl && N.nl.length || N.el.some(e => e.t === 'OA' || DEP[e.t])) return {html: err('Source transformation here works on circuits with independent sources and resistors only. For dependent sources, op-amps or transistors use Thévenin.')};
  const ld = o.load ? N.el.find(e => e.id === o.load) : null, ports = ld ? [ld.a, ld.b] : N.term.a != null && N.term.b != null ? [N.term.a, N.term.b] : null, out = [];
  // branch: V in series with R (type s), or J in parallel with R (type p); + side is a; pure R: V = 0, pure V: R = 0, pure I: R = ∞
  let B = N.el.filter(e => e !== ld).map(e => e.t === 'R' ? {a: e.a, b: e.b, ty: 'r', R: e.val, n: sub(e.lab)} : e.t === 'V' ? {a: e.a, b: e.b, ty: 's', V: e.val, R: 0, n: sub(e.lab)} : {a: e.a, b: e.b, ty: 'p', J: -e.val, R: Infinity, n: sub(e.lab)});
  const thy = x => `${unit(x.V, 'V')} in series with ${unit(x.R, 'Ω')}`, nor = x => `${unit(x.J, 'A')} in parallel with ${unit(x.R, 'Ω')}`, pairs = [];
  out.push(note('A voltage source V in series with R and a current source I in parallel with the same R behave identically at their two terminals when') + eqd('V = I·R &nbsp;⟺&nbsp; I = V / R &nbsp; <span class="mut">(the arrow of I points to the + side of V)</span>'));
  // every pair that can be transformed as drawn
  const degOf = k => N.el.filter(e => e.a === k || e.b === k).length;
  N.el.forEach(s => { if (s.t === 'V') N.el.forEach(r => { if (r.t !== 'R') return; const k = [s.a, s.b].find(q => q === r.a || q === r.b); if (k == null || degOf(k) !== 2 || k === N.ref && N.el.length > 2 && degOf(k) !== 2) return; pairs.push(`${sub(s.lab)} = ${unit(s.val, 'V')} in series with ${sub(r.lab)} = ${unit(r.val, 'Ω')} &nbsp;⟶&nbsp; I = V/R = <b>${unit(s.val / r.val, 'A')}</b> in parallel with <b>${unit(r.val, 'Ω')}</b>`); });
    if (s.t === 'I') N.el.forEach(r => { if (r.t === 'R' && ((r.a === s.a && r.b === s.b) || (r.a === s.b && r.b === s.a))) pairs.push(`${sub(s.lab)} = ${unit(s.val, 'A')} in parallel with ${sub(r.lab)} = ${unit(r.val, 'Ω')} &nbsp;⟶&nbsp; V = I·R = <b>${unit(s.val * r.val, 'V')}</b> in series with <b>${unit(r.val, 'Ω')}</b>`); }); });
  out.push(H('Sources you can transform in this drawing', pairs.length ? eqd(pairs.join('<br>')) : note('No source sits directly in series with a resistor (voltage) or in parallel with one (current).')));
  if (!ports) return {html: out.join('') + note('Tap a resistor to make it the load (or place terminals a and b) and the circuit is reduced toward it, one transformation at a time.'), pairs};
  const [pa, pb] = ports, steps = []; if (pa === pb) return {html: out.join('') + err('Terminals a and b are on the same node.')};
  const flip = x => ({...x, a: x.b, b: x.a, V: x.V == null ? x.V : -x.V, J: x.J == null ? x.J : -x.J}), toP = x => { if (x.ty === 'p') return x; const J = (x.V || 0) / x.R; if (x.ty === 's') steps.push(`${x.n}: ${thy(x)} ⟶ <b>${unit(J, 'A')}</b> in parallel with ${unit(x.R, 'Ω')} <span class="mut">(transform)</span>`); return {...x, ty: 'p', J}; },
    toS = x => { if (x.ty === 's') return x; const V = (x.J || 0) * x.R; if (x.ty === 'p') steps.push(`${x.n}: ${nor(x)} ⟶ <b>${unit(V, 'V')}</b> in series with ${unit(x.R, 'Ω')} <span class="mut">(transform)</span>`); return {...x, ty: 's', V}; };
  let c = 0; const nmk = () => String.fromCharCode(65 + c++ % 26);
  for (let g = 0; g < 400 && B.length > 1; g++){
    B = B.filter(x => x.a !== x.b);
    const dg = new Map(); B.forEach(x => [x.a, x.b].forEach(k => dg.set(k, (dg.get(k) || 0) + 1)));
    const dang = B.find(x => [x.a, x.b].some(k => dg.get(k) === 1 && k !== pa && k !== pb)); if (dang){ steps.push(`${dang.n} has an open end: no current, remove it.`); B = B.filter(x => x !== dang); continue; }
    let grp = null; for (const x of B){ const l = B.filter(y => (y.a === x.a && y.b === x.b) || (y.a === x.b && y.b === x.a)); if (l.length > 1){ grp = l; break; } }
    if (grp){
      const n = nmk(), al = grp.map(x => x.a === grp[0].a ? x : flip(x)), iv = al.find(x => x.ty === 's' && x.R === 0);
      let r; if (iv){ steps.push(`${iv.n} is an ideal voltage source across ${al.filter(x => x !== iv).map(x => x.n).join(', ')}: what is in parallel with it does not change the terminals, so it is dropped.`); r = {...iv}; }
      else { const p = al.map(toP), J = p.reduce((s, x) => s + (x.J || 0), 0), G = p.reduce((s, x) => s + 1 / x.R, 0), R = G ? 1 / G : Infinity, js = p.filter(x => x.J), rs = p.filter(x => isFinite(x.R)); r = {a: al[0].a, b: al[0].b, ty: J || !isFinite(R) ? 'p' : 'r', J, R, n: `<b>${n}</b>`};
        steps.push(`${n}: in parallel${js.length > 1 ? ` I = ${js.map(x => num(x.J)).join(' + ').replace(/\+ −/g, '− ')} = <b>${unit(J, 'A')}</b>` : ''}${rs.length > 1 ? ` &nbsp;R = ${rs.map(x => num(x.R)).join(' ∥ ')} = <b>${unit(R, 'Ω')}</b>` : ''}${js.length < 2 && rs.length < 2 ? ` ⟹ ${nor(r)}` : ''}`); }
      B = B.filter(x => !grp.includes(x)).concat(r); continue;
    }
    const mid = [...dg].find(([k, d]) => d === 2 && k !== pa && k !== pb);
    if (mid){
      const k = mid[0]; let [p, q] = B.filter(x => x.a === k || x.b === k); B = B.filter(x => x !== p && x !== q); if (p.b !== k) p = flip(p); if (q.a !== k) q = flip(q);
      const n = nmk(), ii = [p, q].find(x => x.ty === 'p' && !isFinite(x.R)); let r;
      if (ii){ steps.push(`${ii.n} is an ideal current source in series with ${(ii === p ? q : p).n}: the branch current is fixed, so the other part is dropped.`); r = {...ii, a: p.a, b: q.b}; }
      else { const s = [toS(p), toS(q)], V = (s[0].V || 0) + (s[1].V || 0), R = s[0].R + s[1].R, vs = s.filter(x => x.V); r = {a: p.a, b: q.b, ty: V || !R ? 's' : 'r', V, R, n: `<b>${n}</b>`}; steps.push(`${n}: in series${vs.length > 1 ? ` V = ${vs.map(x => num(x.V)).join(' + ').replace(/\+ −/g, '− ')} = <b>${unit(V, 'V')}</b>` : ''}${s[0].R && s[1].R ? ` &nbsp;R = ${num(s[0].R)} + ${num(s[1].R)} = <b>${unit(R, 'Ω')}</b>` : ''}${vs.length < 2 && !(s[0].R && s[1].R) ? ` ⟹ ${thy(r)}` : ''}`); }
      B.push(r); continue;
    }
    // stuck on a bridge: three plain resistors in a Δ become a Y, or three meeting at a node become a Δ
    const rs = B.filter(x => x.ty === 'r' || (x.ty === 's' && !x.V && x.R) || (x.ty === 'p' && !x.J && isFinite(x.R))), at = (p, q) => rs.find(x => (x.a === p && x.b === q) || (x.a === q && x.b === p)), ks = [...dg.keys()], mk = (a, b, R) => ({a, b, ty: 'r', R, n: `<b>${nmk()}</b>`}); let dn = false;
    for (let i = 0; i < ks.length && !dn; i++) for (let j = i + 1; j < ks.length && !dn; j++) for (let k = j + 1; k < ks.length && !dn; k++){ const p = at(ks[i], ks[j]), q = at(ks[j], ks[k]), r = at(ks[i], ks[k]); if (!p || !q || !r || ![ks[i], ks[j], ks[k]].some(z => dg.get(z) === 3 && z !== pa && z !== pb)) continue;
      const o = -100 - g, s = p.R + q.R + r.R, Y = [mk(ks[i], o, p.R * r.R / s), mk(ks[j], o, p.R * q.R / s), mk(ks[k], o, q.R * r.R / s)]; steps.push(`<b>Δ → Y</b>: ${[p, q, r].map(x => x.n).join(', ')} form a Δ of plain resistors. Each Y resistance = product of the two sides at its corner ÷ sum of the three: ${Y.map(x => `${x.n} = <b>${unit(x.R, 'Ω')}</b>`).join(', ')}`); B = B.filter(x => x !== p && x !== q && x !== r).concat(Y); dn = true; }
    if (dn) continue;
    const c3 = ks.find(k => k !== pa && k !== pb && dg.get(k) === 3 && rs.filter(x => x.a === k || x.b === k).length === 3);
    if (c3 != null){ const [p, q, r] = rs.filter(x => x.a === c3 || x.b === c3), o = x => x.a === c3 ? x.b : x.a, s = p.R * q.R + q.R * r.R + r.R * p.R, Y = [mk(o(p), o(q), s / r.R), mk(o(q), o(r), s / p.R), mk(o(p), o(r), s / q.R)]; steps.push(`<b>Y → Δ</b>: ${[p, q, r].map(x => x.n).join(', ')} meet at one point. Each Δ side = (R<sub>1</sub>R<sub>2</sub> + R<sub>2</sub>R<sub>3</sub> + R<sub>3</sub>R<sub>1</sub>) ÷ the opposite resistance: ${Y.map(x => `${x.n} = <b>${unit(x.R, 'Ω')}</b>`).join(', ')}`); B = B.filter(x => x !== p && x !== q && x !== r).concat(Y); continue; }
    // sources inside the bridge: move an ideal source through a node, then turn a star with sources into a mesh
    const inner = ks.filter(k => k !== pa && k !== pb), touch = k => B.filter(x => x.a === k || x.b === k), out0 = (x, k) => x.b === k ? x : flip(x);
    const iI = B.find(x => x.ty === 'p' && !isFinite(x.R));
    if (iI){ // the same current sent along a path of other branches leaves every node's current balance unchanged
      const from = new Map([[iI.b, null]]), qu = [iI.b]; while (qu.length && !from.has(iI.a)){ const u = qu.shift(); B.forEach(x => { if (x === iI || x.ty === 'p' && !isFinite(x.R)) return; const v = x.a === u ? x.b : x.b === u ? x.a : null; if (v != null && !from.has(v)){ from.set(v, {u, x}); qu.push(v); } }); }
      if (from.has(iI.a)){ const add = [], nm = []; for (let v = iI.a; v !== iI.b;){ const {u, x} = from.get(v); add.push({a: v, b: u, ty: 'p', J: iI.J, R: Infinity, n: iI.n + '′'.repeat(add.length + 1)}); nm.push(x.n); v = u; }
        steps.push(`<b>Move the current source</b> ${iI.n} = ${unit(Math.abs(iI.J), 'A')}: the same current sent across ${nm.join(', then ')} enters and leaves every node on the way, so nothing changes.`); B = B.filter(x => x !== iI).concat(add); continue; } }
    const iv = B.find(x => x.ty === 's' && x.R === 0 && [x.a, x.b].some(k => inner.includes(k)));
    if (iv){ const k = inner.includes(iv.b) ? iv.b : iv.a, e = out0(iv, k), oth = touch(k).filter(x => x !== iv).map(x => { const y = toS(out0(x, k)), V = (y.V || 0) - e.V; return {...y, b: e.a, V, ty: 's'}; });
      steps.push(`<b>Move the voltage source</b> ${iv.n} = ${unit(Math.abs(iv.V), 'V')} through the node it feeds: it appears in series in every other branch of that node (${oth.map(x => `${x.n}: ${unit(x.V, 'V')}`).join(', ')}), and the node joins the other end.`); B = B.filter(x => x.a !== k && x.b !== k).concat(oth); continue; }
    const st = inner.slice().sort((x, y) => dg.get(x) - dg.get(y))[0];
    if (st != null){ const L = touch(st).map(x => toS(out0(x, st))), G = L.reduce((t, x) => t + 1 / x.R, 0), Y = []; L.forEach((x, i) => L.slice(i + 1).forEach(y => { const V = (x.V || 0) - (y.V || 0), R = x.R * y.R * G; Y.push({a: x.a, b: y.a, ty: Math.abs(V) > 1e-12 ? 's' : 'r', V: Math.abs(V) > 1e-12 ? V : 0, R, n: `<b>${nmk()}</b>`, of: [x.n, y.n]}); }));
      steps.push(`<b>Star with sources → ${L.length === 3 ? 'Δ' : 'mesh'}</b>: ${L.map(x => x.n).join(', ')} meet at one point. Between two ends: R = R<sub>i</sub>·R<sub>j</sub>·(Σ 1/R) and V = V<sub>i</sub> ${MINUS} V<sub>j</sub>: ${Y.map(x => `${x.n} (${x.of.join(', ')}) = <b>${unit(x.R, 'Ω')}</b>${x.V ? ` with <b>${unit(x.V, 'V')}</b>` : ''}`).join(', ')}`); B = B.filter(x => x.a !== st && x.b !== st).concat(Y); continue; }
    break;
  }
  out.push(H(`Reducing the circuit toward ${ld ? sub(ld.lab) : 'a–b'}`, steps.length ? `<ol class="stl">${steps.map(s => `<li>${s}</li>`).join('')}</ol>` : note('Nothing to combine.')));
  if (B.length !== 1 || !((B[0].a === pa && B[0].b === pb) || (B[0].a === pb && B[0].b === pa))) return {html: out.join('') + err('What is left has sources inside a bridge, which source transformation cannot finish. Use Thévenin, Nodal or Mesh.'), pairs};
  let z = B[0].a === pa ? B[0] : flip(B[0]); const isc = z.ty === 'p' && !isFinite(z.R), V = isc ? NaN : z.ty === 'p' ? z.J * z.R : z.V || 0, R = z.R;
  out.push(H('Result', eqd(isc ? `Only an ideal current source is left: <b>${unit(z.J, 'A')}</b>` : `V<sub>th</sub> = <b>${unit(V, 'V')}</b> in series with R<sub>th</sub> = <b>${unit(R, 'Ω')}</b>${R > 0 ? `<br>I<sub>N</sub> = V<sub>th</sub>/R<sub>th</sub> = <b>${unit(V / R, 'A')}</b> in parallel with R<sub>th</sub>` : ''}`) + (ld ? eqd(isc ? `i<sub>${esc(ld.lab)}</sub> = <b>${unit(z.J, 'A')}</b>` : `i<sub>${esc(ld.lab)}</sub> = ${fr('V<sub>th</sub>', 'R<sub>th</sub> + ' + sub(ld.lab))} = <b>${unit(V / (R + ld.val), 'A')}</b>, &nbsp; v = <b>${unit(V * ld.val / (R + ld.val), 'V')}</b>`) : '')));
  return {html: out.join(''), Vt: V, Rt: R, In: isc ? z.J : V / R, pairs, load: ld};
}

// ====================================================================================
// CHECK THE STUDENT'S EQUATION against the correct system. eqs: [{l: lin (=0), n: name}], user: lin (=0)
// ====================================================================================
function checkEquation(eqs, vars, user, sol, vname = k => k){
  const co = (l, k) => k === '1' ? l.c : l.t[k] || 0, keys = [...vars, '1'], size = l => Math.max(...keys.map(k => Math.abs(co(l, k)))), us = size(user);
  if (!(us > 1e-12)) return {ok: false, msg: 'Your equation cancels to 0 = 0.'};
  let best = null;
  for (const e of eqs){
    const sc = keys.map(k => [k, co(e.l, k)]).filter(q => Math.abs(q[1]) > 1e-12 * size(e.l));
    for (const [k0, c0] of sc){ const f = co(user, k0) / c0; if (Math.abs(f) < 1e-12) continue; // try the scale that makes this term agree
      const bad = keys.filter(k => Math.abs(co(user, k) - f * co(e.l, k)) > 2e-3 * Math.max(Math.abs(f * co(e.l, k)), Math.abs(co(user, k)), 1e-9 * us)), key = bad.length + (Math.abs(Math.abs(f) - 1) < 2e-3 ? 0 : 0.5);
      if (!best || key < best.key) best = {key, bad, f, e, right: keys.length - bad.length}; }
  }
  if (best && !best.bad.length) return {ok: true, n: best.e.n, msg: `Correct. This is the equation of ${best.e.n}.`};
  // a true combination of the correct equations is also fine
  const A = eqs.map(e => keys.map(k => co(e.l, k) / size(e.l))), rank = M => { M = M.map(r => [...r]); let r = 0; for (let c = 0; c < keys.length && r < M.length; c++){ let p = r; for (let i = r + 1; i < M.length; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i; if (Math.abs(M[p][c]) < 1e-4) continue; [M[r], M[p]] = [M[p], M[r]]; for (let i = r + 1; i < M.length; i++){ const f = M[i][c] / M[r][c]; for (let j = c; j < keys.length; j++) M[i][j] -= f * M[r][j]; } r++; } return r; };
  const u = keys.map(k => co(user, k) / us), res = sol ? Math.abs(vars.reduce((s, k, i) => s + co(user, k) * sol[i], user.c)) / Math.max(1e-12, ...vars.map((k, i) => Math.abs(co(user, k) * sol[i])), Math.abs(user.c)) : 1;
  if (res < 2e-3 && rank(A.concat([u])) === rank(A) && eqs.length < vars.length + 1 && best && best.bad.length > 1 && best.right < 2) return {ok: true, comb: true, msg: 'It is true for this circuit, but it is a combination of the standard equations, not one of them.'};
  if (!best) return {ok: false, msg: 'None of the terms match an equation of this circuit.'};
  const k = best.bad[0], want = best.f * co(best.e.l, k), got = co(user, k), nm = k === '1' ? 'the source (constant) term' : `the coefficient of ${vname(k)}`;
  const why = Math.abs(want) < 1e-12 ? 'should not be there' : Math.abs(got) < 1e-12 ? `is missing: it should be ${num(k === '1' ? -want : want)}${k === '1' ? ' on the right-hand side' : ''}` : Math.abs(got + want) < 2e-3 * Math.abs(want) ? 'has the wrong sign' : `is ${num(k === '1' ? -got : got)}, it should be ${num(k === '1' ? -want : want)}`;
  return {ok: false, n: best.e.n, k, msg: `Closest to the equation of ${best.e.n}: ${nm} ${why}.${best.bad.length > 1 ? ` (${best.bad.length - 1} more term${best.bad.length > 2 ? 's' : ''} differ.)` : ''}`, comb: res < 2e-3};
}

// ====================================================================================
// NETLIST → DRAWING. One element a line:  R1 1 2 2k   V1 1 0 10 [phase]   I1 0 2 3m   E1 3 0 R2 0.5   S1 1 2 open
// ====================================================================================
// parts with more than two pins: the netlist order of their nodes, and the column (in grid steps) where each pin's wire goes down
const MP = {Q: {n: 3, eg: 'Q1 collector base emitter npn 100', o: ['c', 'b', 'e'], col: {b: -2, c: 2, e: 1}, pr: w => ({pol: /pnp/i.test(w.join(' ')) ? 'pnp' : 'npn', beta: w.find(x => isFinite(parseVal(x))) || '100'})},
  M: {n: 3, eg: 'M1 drain gate source nmos 2 0.5m', o: ['d', 'g', 's'], col: {g: -2, d: 2, s: 1}, pr: w => { const p = /pmos/i.test(w.join(' ')), v = w.filter(x => isFinite(parseVal(x))); return {ch: p ? 'p' : 'n', vt: v[0] || (p ? '-2' : '2'), K: v[1] || '0.5m'}; }},
  OA: {n: 3, eg: 'U1 in+ in− out', o: ['p', 'n', 'o'], col: {n: -4, p: -3, o: 3}, pr: w => { const v = w.filter(x => isFinite(parseVal(x))); return v.length > 1 ? {vp: v[0], vn: v[1]} : {}; }},
  XF: {n: 4, eg: 'T1 p+ p− s+ s− 10:1', o: ['p1', 'p2', 's1', 's2'], col: {p1: -3, p2: -2, s1: 3, s2: 2}, pr: w => ({n: w[0] || '1:1', ...(isFinite(parseVal(w[1])) ? {xk: 'real', L1: w[1], k: w[2] || '0.99'} : {})})},
  POT: {n: 3, eg: 'P1 a b wiper 10k 50', o: ['a', 'b', 'w'], col: {a: 3, b: 1, w: 2}, pr: w => ({val: w[0] || '10k', pos: w[1] || '50'})}};
function fromNetlist(text){
  const EL = [], bad = m => { throw new Error(m); }, TY = {R: 'R', V: 'V', I: 'I', C: 'C', L: 'L', E: 'E', G: 'G', H: 'H', F: 'F', D: 'D', S: 'SW', Q: 'Q', M: 'M', T: 'XF', U: 'OA', X: 'OA', P: 'POT'}, names = new Set();
  String(text).split(/\n+/).forEach((ln, i) => {
    ln = ln.replace(/^\s*\*.*|;.*$/g, '').trim(); if (!ln || /^\.(end|op|title)/i.test(ln)) return;
    const w = ln.split(/[\s,()=]+/).filter(Boolean).map((z, k) => k > 2 ? z.replace(/^([\d.]+)meg$/i, '$1M') : z), at = `Line ${i + 1}: `, t = TY[w[0][0].toUpperCase()]; if (!t) bad(at + `“${w[0]}” does not start with a known letter (R, V, I, C, L, D, S, E, G, H, F, Q, M, T, U, P).`);
    if (MP[t]){ const m = MP[t]; if (w.length < 1 + m.n) bad(at + `write  ${m.eg}`); if (names.has(w[0])) bad(at + `the name ${w[0]} is used twice.`); names.add(w[0]); const g0 = n => /^(0|gnd|ref)$/i.test(n) ? '0' : n; EL.push({t, lab: w[0].replace(/[^A-Za-z0-9_]/g, '').slice(0, 6), nd: w.slice(1, 1 + m.n).map(g0), pr: m.pr(w.slice(1 + m.n))}); return; }
    if (w.length < (t === 'D' || t === 'SW' ? 3 : 4)) bad(at + `write  name  node+  node−  value,  for example  R1 1 2 2k`);
    if (names.has(w[0])) bad(at + `the name ${w[0]} is used twice.`); names.add(w[0]);
    const g = n => /^(0|gnd|ref)$/i.test(n) ? '0' : n, e = {t, lab: w[0].replace(/[^A-Za-z0-9_]/g, '').slice(0, 6), a: g(w[1]), b: g(w[2])}; if (e.a === e.b) bad(at + `both ends of ${w[0]} are on node ${e.a}.`);
    if (DEP[t]){ if (w.length < 5) bad(at + `a dependent source needs the controlling element and the gain:  ${w[0]} ${w[1]} ${w[2]} R1 0.5`); e.ctl = w[3]; e.k = w[4]; if (!isFinite(parseVal(e.k))) bad(at + `“${e.k}” is not a number.`); }
    else if (t === 'SW') e.closed = /closed|on|1/i.test(w[3] || ''); else if (t !== 'D'){ const k = /^(dc|ac)$/i.test(w[3]) && w[4] ? 4 : 3; e.val = w[k].replace(/meg$/i, 'M'); const wv = /^(sin|pulse|square|tri|step)$/i.test(w[3]) && w[3].toLowerCase(); if (wv && (t === 'V' || t === 'I')){ if (![w[4], w[5]].every(z => isFinite(parseVal(z)))) bad(at + `write  ${w[0]} ${w[1]} ${w[2]} ${wv} offset amplitude ${wv === 'step' ? 'time' : 'frequency'}`); Object.assign(e, {val: w[4], wf: wv, amp: w[5], ...(wv === 'step' ? {td: w[6] || '0'} : {fq: w[6] || '50', ...(w[7] ? {[wv === 'sin' || wv === 'tri' ? 'ph' : 'duty']: w[7]} : {})})}); EL.push(e); return; } if (!isFinite(parseVal(e.val))) bad(at + `“${w[k]}” is not a value (try 2k, 10u, 4.7).`); if ((t === 'V' || t === 'I') && w[k + 1] && isFinite(parseVal(w[k + 1]))) e.ph = w[k + 1]; }
    EL.push(e);
  });
  if (!EL.length) bad('Type at least one element, for example  R1 1 2 2k');
  EL.forEach(e => { if (e.ctl && !EL.some(q => q.lab === e.ctl)) bad(`${e.lab}: there is no element named ${e.ctl}.`); });
  let nodes = [...new Set(EL.flatMap(e => e.nd || [e.a, e.b]))]; const g0 = nodes.includes('0') ? '0' : nodes[nodes.length - 1];
  // rows: the ground rail at the bottom, the other nodes ordered so that connected ones are close
  const best = {c: Infinity, o: null}, oth = nodes.filter(n => n !== g0), cost = o => EL.reduce((s, e) => s + (e.nd ? 0 : 1) * Math.abs(o.indexOf(e.a) - o.indexOf(e.b)) ** 1.5, 0);
  let ord = [...oth, g0]; for (let pass = 0; pass < 40; pass++){ let ch = false; for (let i = 0; i < oth.length; i++) for (let j = i + 1; j < oth.length; j++){ const t = [...ord]; [t[i], t[j]] = [t[j], t[i]]; if (cost(t) < cost(ord) - 1e-9){ ord = t; ch = true; } } if (!ch) break; }
  const P = [], W = [], Sg = X.S, row = n => ord.indexOf(n) * 3 * Sg; let id = 1; const span = new Map(), touch = (n, x) => { const s = span.get(n) || [x, x]; span.set(n, [Math.min(s[0], x), Math.max(s[1], x)]); };
  let xc = 0;
  EL.forEach(e => { if (e.nd){ const m = MP[e.t], cs = Object.values(m.col), y = -3 * Sg; if (xc) xc += Sg; xc -= Math.min(...cs) * Sg; const p = {id: id++, t: e.t, x: xc, y, rot: 0, lab: e.lab, val: '', ...e.pr}; P.push(p); X.pinsOf(p).forEach(q => { const n = e.nd[m.o.indexOf(q.k)], cx0 = xc + m.col[q.k] * Sg; W.push({a: {x: q.x, y: q.y}, b: {x: cx0, y: row(n)}, vf: false}); touch(n, cx0); }); xc += Math.max(...cs) * Sg + 2 * Sg; return; }
    const x = xc; xc += 3 * Sg; const ya = row(e.a), yb = row(e.b), up = ya < yb, y0 = Math.min(ya, yb), y1 = Math.max(ya, yb), yc = y0 + 1.5 * Sg - (1.5 * Sg % Sg) + Sg - Sg * (1.5 % 1 ? 0 : 1);
    const y = y0 + Sg; // the part takes one grid step below the upper rail
    const p = {id: id++, t: e.t, x, y: y + Sg - Sg, rot: up ? 0 : 2, lab: e.lab, val: e.val || ''}; p.y = y0 + 2 * Sg - Sg; if (y1 - y0 > 2 * Sg) p.y = y0 + Sg;
    if (e.k != null){ p.k = e.k; p.ctl = e.ctl; } if (e.ph) p.ph = e.ph; if (e.wf) ['wf', 'amp', 'fq', 'duty', 'td'].forEach(k => { if (e[k] != null) p[k] = e[k]; }); if (e.t === 'D'){ p.dk = 'diode'; p.vf = '0.7'; } if (e.t === 'SW'){ p.closed = e.closed; p.tog = true; }
    P.push(p); W.push({a: {x, y: p.y + Sg}, b: {x, y: y1}, vf: true}); touch(e.a, x); touch(e.b, x); });
  span.forEach(([a, b], n) => { if (b > a) W.push({a: {x: a, y: row(n)}, b: {x: b, y: row(n)}, vf: false}); });
  if (nodes.includes('0')) P.push({id: id++, t: 'GND', x: span.get('0')[0], y: row('0'), rot: 0, val: '', lab: ''});
  const D = {parts: P, wires: W.filter(w => w.a.x !== w.b.x || w.a.y !== w.b.y).map((w, i) => ({id: 1000 + i, ...w})), load: null, target: null};
  return D;
}

// ====================================================================================
// TRANSISTOR LOAD LINE and SENSOR SWEEP
// ====================================================================================
function loadLine(N, op, id){
  const k = N.nl.findIndex(d => d.id === id), d = N.nl[k]; if (!d || d.t !== 'Q' || !op.rd) return null;
  const S = op.S.map((s, i) => i === k ? 'act' : s), M = X.linearize(N, S), sg = d.pnp ? -1 : 1;
  const vce = ic => { const Q = variant(M, q => { q.el = q.el.map(e => e.id === d.id + 0.2 ? {id: e.id, t: 'I', lab: e.lab, a: e.a, b: e.b, val: ic, hide: true} : e); }), R = mna(Q, N.ref != null ? N.ref : undefined); return R ? sg * (R.v[d.c] - R.v[d.e]) : NaN; };
  const v0 = vce(0), v1 = vce(1e-3), r = (v0 - v1) / 1e-3; if (!(v0 > 0) || !(r > 0)) return null;
  const q = op.rd[k], imax = v0 / r, W = 320, Hh = 170, X0 = v => 46 + (W - 62) * v / (v0 * 1.05), Y = i => Hh - 26 - (Hh - 44) * i / (imax * 1.12), sat = Math.max(d.vsat, 0.05), ib = Math.max(q.ib, 0) * d.beta, tx = (x, y, s, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}">${s}</text>`;
  const cur = Math.min(ib, imax * 1.1), svg = `<svg class="eqv tplot" viewBox="0 0 ${W} ${Hh}"><path d="M46 12V${Hh - 26}H${W - 10}" style="fill:none"/><path d="M${X0(0)} ${Y(imax)}L${X0(v0)} ${Y(0)}" style="fill:none;stroke:var(--acc);stroke-width:2.2"/><path d="M${X0(0)} ${Y(0)}L${X0(sat)} ${Y(cur)}H${W - 12}" style="fill:none;stroke:var(--g1);stroke-width:1.8"/><circle cx="${X0(Math.max(q.vce, 0))}" cy="${Y(q.ic)}" r="4.5" style="fill:var(--acc);stroke:none"/>` +
    tx(X0(Math.max(q.vce, 0)) + 8, Y(q.ic) - 8, 'Q', 'start') + tx(42, Y(imax) + 4, unit(imax, 'A', 3), 'end') + tx(X0(v0), Hh - 10, unit(v0, 'V', 3)) + tx(W - 14, Y(cur) - 5, `I_B = ${unit(q.ib, 'A', 3)}`, 'end') + tx(42, 14, 'I_C', 'end') + tx(W / 2, Hh - 10, d.pnp ? 'V_EC' : 'V_CE') + '</svg>';
  return {v0, r, imax, svg, html: H(`Load line of ${sub(d.lab)}`, note(`The rest of the circuit fixes a straight line between V<sub>${d.pnp ? 'EC' : 'CE'}</sub> and I<sub>C</sub>:`) + eqd(`V<sub>${d.pnp ? 'EC' : 'CE'}</sub> = ${num(v0)} ${MINUS} ${unit(r, 'Ω')} · I<sub>C</sub><br>cutoff end: ${unit(v0, 'V')} at I<sub>C</sub> = 0, &nbsp; saturation end: ${unit(imax, 'A')} at V = 0<br>Q point: <b>${unit(q.vce, 'V')}, ${unit(q.ic, 'A')}</b> (${X.sname(d, q.st)})`) + `<div class="eqvs"><div>${svg}</div></div>`)};
}
// voltage across a part while its sensor's T (or light) changes: pts [[x, v]]
function sweep(D, id, key, from, to, n = 60, logx = false){
  const pts = [];
  for (let k = 0; k <= n; k++){ const x = logx ? from * (to / from) ** (k / n) : from + (to - from) * k / n, N = build({parts: D.parts.map(p => p.id === id ? Object.assign({}, p, {[key]: String(x)}) : p), wires: D.wires}); if (!ok(N)) return null; const R = X.dcSolve(N).R; if (!R) return null; const e = N.el.find(q => q.id === id); if (!e) return null; pts.push([x, R.Vd[id], e.val]); }
  return pts;
}
Object.assign(X, {cx, cgauss, pol, rect, cmna, ac, second, transient, sourceTransform, checkEquation, fromNetlist, loadLine, sweep, curves});
if (typeof module !== 'undefined' && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
