/* Electric-circuit engine, part 3 (adds to EC.esolve, no DOM): time simulation of any drawing.
   Every C, L, transformer, switch, diode, transistor and op-amp is stepped through time with TR-BDF2 (second order,
   no false ringing) and Newton iterations; the step is halved until the curves stop changing. */
(function(root){
'use strict';
const X = typeof module !== 'undefined' && module.exports ? require('./elecmore.js') : root.EC.esolve;
const {H, note, eqd, err, ok, esc, VTH} = X._, {num, unit, sub, parseVal, build, pickRef, nodeNames, VT, DEP} = X;
const pv = (x, d) => { const v = parseVal(x); return isFinite(v) ? v : d; }, VTH0 = VTH(27), RON = 1e-3, ROFF = 1e10, GMIN = 1e-11, GD = 1e-9, TAU = 2 * Math.PI;

// ---------- sources that change with time ----------
const WF = {dc: 'constant (DC)', sin: 'sine', square: 'square ±', pulse: 'pulse train', tri: 'triangle', step: 'step'};
function wave(p){
  const wf = p.wf || 'dc', v = pv(p.val, 0), A = pv(p.amp, 0), f = pv(p.fq, 50), ph = pv(p.ph, 0) / 360, td = Math.max(0, pv(p.td, 0)), du = Math.min(.999, Math.max(.001, pv(p.duty, 50) / 100)), fr0 = x => x - Math.floor(x + 1e-9);
  if (wf === 'sin') return {f, dc: v, at: t => t < td ? v : v + A * Math.sin(TAU * (f * (t - td) + ph)), br: () => [td]};
  const edges = pts => T => { const r = [td]; for (let k = 0; k <= (T - td) * f + 1 && r.length < 4000; k++) pts.forEach(q => { const t = td + (k + q - ph) / f; if (t > td && t < T) r.push(t); }); return r; };
  if (wf === 'square' || wf === 'pulse') return {f, dc: v, at: t => t < td ? v : v + (fr0(f * (t - td) + ph) < du ? A : wf === 'pulse' ? 0 : -A), br: edges([0, du])};
  if (wf === 'tri') return {f, dc: v, at: t => { if (t < td) return v; const x = fr0(f * (t - td) + ph); return v + A * (x < .25 ? 4 * x : x < .75 ? 2 - 4 * x : 4 * x - 4); }, br: edges([.25, .75])};
  if (wf === 'step') return {f: 0, dc: v, at: t => t < td ? v : v + A, br: () => [td]};
  return {f: 0, dc: v, at: () => v, br: () => []};
}

// ---------- dense LU ----------
function lu(A){
  const n = A.length, P = new Array(n); for (let i = 0; i < n; i++){ let m = 0; for (const x of A[i]) if (Math.abs(x) > m) m = Math.abs(x); if (!m) return null; P[i] = i; A[i].s = m; }
  for (let c = 0; c < n; c++){
    let p = c, b = 0; for (let r = c; r < n; r++){ const q = Math.abs(A[r][c]) / A[r].s; if (q > b){ b = q; p = r; } } if (b < 1e-17) return null;
    if (p !== c){ [A[p], A[c]] = [A[c], A[p]]; [P[p], P[c]] = [P[c], P[p]]; }
    const R = A[c], d = R[c]; for (let r = c + 1; r < n; r++){ const Q = A[r]; if (Q[c]){ const m = Q[c] /= d; for (let k = c + 1; k < n; k++) if (R[k]) Q[k] -= m * R[k]; } }
  }
  return {A, P};
}
function luSolve({A, P}, b){ const n = A.length, x = new Float64Array(n); for (let i = 0; i < n; i++){ let s = b[P[i]]; const R = A[i]; for (let k = 0; k < i; k++) s -= R[k] * x[k]; x[i] = s; } for (let i = n - 1; i >= 0; i--){ let s = x[i]; const R = A[i]; for (let k = i + 1; k < n; k++) s -= R[k] * x[k]; x[i] = s / R[i]; } return x; }

// ---------- device models ----------
const ex = x => x > 80 ? [Math.exp(80) * (1 + x - 80), Math.exp(80)] : x < -200 ? [0, 0] : [Math.exp(x), Math.exp(x)];
const lim = (v, old, nv, vc) => { if (v > vc && Math.abs(v - old) > 2 * nv){ if (old > 0){ const a = 1 + (v - old) / nv; return a > 0 ? old + nv * Math.log(a) : vc; } return nv * Math.log(Math.max(v / nv, 1e-9)); } return v; };
function devInit(d){
  if (d.t === 'D'){ d.nv = d.exp ? d.nn * VTH(d.T) : (d.vf > 1.2 ? 2 : 1) * VTH0; d.I0 = d.exp ? d.Is : .01 / (Math.exp(Math.max(d.vf, .05) / d.nv) - 1); d.vc = d.nv * Math.log(d.nv / Math.SQRT2 / d.I0); d.last = [0, 0]; }
  if (d.t === 'Q'){ d.I0 = 1e-3 / Math.exp(d.vbe / VTH0); d.vc = VTH0 * Math.log(VTH0 / Math.SQRT2 / d.I0); d.br = .1; d.last = [0, 0]; }
}
// each returns [[from, to, i0, [[node, g]…]]…]: the current from → to is i0 + Σ g·v(node)
function devStamp(d, v, st){
  if (d.t === 'D'){
    let u = lim(v[d.a] - v[d.b], d.last[0], d.nv, d.vc); const z = isFinite(d.vz); if (z){ const w = lim(-u - d.vz + d.vc, d.last[1], d.nv, d.vc); if (w !== -u - d.vz + d.vc) u = -(w + d.vz - d.vc); d.last[1] = w; } d.last[0] = u; st.lim = Math.max(st.lim, Math.abs(u - (v[d.a] - v[d.b])));
    const [e, g0] = ex(u / d.nv); let i = d.I0 * (e - 1), g = d.I0 * g0 / d.nv + GD; if (z){ const [q, h] = ex((-u - d.vz) / d.nv); i -= 5e-3 * q; g += 5e-3 * h / d.nv; } d.i = i + g * (v[d.a] - v[d.b] - u); return [[d.a, d.b, i - g * u, [[d.a, g], [d.b, -g]]]];
  }
  if (d.t === 'Q'){
    const s = d.pnp ? -1 : 1, V = VTH0, ube = lim(s * (v[d.b] - v[d.e]), d.last[0], V, d.vc), ubc = lim(s * (v[d.b] - v[d.c]), d.last[1], V, d.vc); st.lim = Math.max(st.lim, Math.abs(ube - s * (v[d.b] - v[d.e])), Math.abs(ubc - s * (v[d.b] - v[d.c]))); d.last = [ube, ubc];
    const [e1, h1] = ex(ube / V), [e2, h2] = ex(ubc / V), If = d.I0 * (e1 - 1), Ir = d.I0 * (e2 - 1), gf = d.I0 * h1 / V + GMIN, gr = d.I0 * h2 / V + GMIN, k = d.va > 0 ? 1 + Math.max(0, ube - ubc) / d.va : 1, dk = d.va > 0 && ube > ubc ? 1 / d.va : 0;
    const ic = (If - Ir) * k - Ir / d.br, ib = If / d.beta + Ir / d.br, cbe = gf * k + (If - Ir) * dk, cbc = -gr * k - (If - Ir) * dk - gr / d.br, bbe = gf / d.beta, bbc = gr / d.br;
    const L = (i, x, y) => [s * (i - x * ube - y * ubc), [[d.b, x + y], [d.e, -x], [d.c, -y]]]; const c = L(ic, cbe, cbc), b = L(ib, bbe, bbc), I = q => s * (q[0] + q[1].reduce((t, [n, g]) => t + g * v[n], 0)); d.ic = I(c); d.ib = I(b); return [[d.c, d.e, ...c], [d.b, d.e, ...b]];
  }
  const s = d.pch ? -1 : 1, vt = s * d.vt; let D = d.d, S = d.s; if (s * (v[D] - v[S]) < 0) [D, S] = [S, D];
  const vg = s * (v[d.g] - v[S]), vd = s * (v[D] - v[S]), ov = vg - vt, lam = d.va > 0 ? 1 / d.va : 0; let i = 0, gm = 0, gd = GD;
  if (ov > 0){ if (vd >= ov){ i = d.K * ov * ov * (1 + lam * vd); gm = 2 * d.K * ov * (1 + lam * vd); gd = d.K * ov * ov * lam + GD; } else { const m = 1 + lam * vd; i = d.K * (2 * ov * vd - vd * vd) * m; gm = 2 * d.K * vd * m; gd = 2 * d.K * (ov - vd) * m + d.K * (2 * ov * vd - vd * vd) * lam + GD; } }
  d.i = (D === d.d ? 1 : -1) * i; return [[D, S, s * (i - gm * vg - gd * vd), [[d.g, gm], [D, gd], [S, -gm - gd]]]];
}

// ---------- the circuit as equations ----------
function model(D){
  const src = new Map(), sw = [], fuse = [], va = new Map();
  const parts = (D.parts || []).map(p => {
    if (p.t === 'V' || p.t === 'I') src.set(p.id, wave(p.model ? {val: String(X.effVal(p))} : p)); if (p.t === 'Q' || p.t === 'M') va.set(p.id, pv(p.va, 0));
    if (p.t === 'SW'){ sw.push(p); return {...p, t: 'R', val: '1'}; }
    if (p.t === 'AM' && !(pv(p.rin, 0) > 0)) return {...p, t: 'V', val: '0', model: ''};
    if (p.t === 'VM' && !(pv(p.rin, 0) > 0)) return {...p, t: 'R', val: '1e12', model: ''};
    if (p.t === 'FU'){ fuse.push(p); return {...p, t: 'R', val: String(RON)}; }
    return p; });
  const N = build({parts, wires: D.wires || []}, {all: true}); if (!ok(N)) return {err: N.msgs.join('<br>'), N}; if (!N.el.length && !N.nl.length) return {err: '', N};
  const ref = pickRef(N).ref, ix = k => k === ref ? -1 : k < ref ? k : k - 1; let n = N.n - 1; const br = new Map();
  N.el.forEach(e => { if (VT[e.t] || e.t === 'OA' || e.t === 'L') br.set(e.id, n++); }); N.nl.forEach(d => { d.va = va.get(d.id) || 0; devInit(d); });
  const swf = p => { const t2 = pv(p.t2, 0), f = pv(p.fq, 0), du = Math.min(.999, Math.max(.001, pv(p.duty, 50) / 100)), c0 = !!p.closed; return {f, at: t => f > 0 ? t >= 0 && (t * f - Math.floor(t * f + 1e-9)) < du : t < 0 ? c0 : (p.tog ? !c0 : c0) !== (t2 > 0 && t >= t2 - 1e-15), br: T => { if (!(f > 0)) return t2 > 0 ? [t2] : []; const r = []; for (let k = 0; k <= T * f + 1 && r.length < 4000; k++) r.push(k / f, (k + du) / f); return r; }}; };
  const S = new Map(sw.map(p => [p.id, swf(p)]));
  return {N, ref, ix, n, br, src, S, fuse: new Map(fuse.map(p => [p.id, pv(p.rating, Infinity)])), blown: new Set(), C: N.el.filter(e => e.t === 'C'), L: N.el.filter(e => e.t === 'L'), OA: N.el.filter(e => e.t === 'OA').map(e => ({e, w: e.gbw > 0 ? TAU * e.gbw : 0, sr: e.sr > 0 ? e.sr * 1e6 : Infinity, hi: isFinite(e.vp) ? e.vp : Infinity, lo: isFinite(e.vn) ? e.vn : -Infinity, st: 'lin', vos: e.vos || 0})), ic: new Map((D.parts || []).filter(p => (p.t === 'C' || p.t === 'L') && isFinite(parseVal(p.ic))).map(p => [p.id, parseVal(p.ic)]))};
}
// one implicit solve: every state's slope is al·x + be(x). al = 0: DC (C open, L short)
function solver(M){
  const {N, ix, n, br} = M, A0 = 1e6; let key = null, base = null, fact = null, uns = null;
  const mat = () => Array.from({length: n}, () => new Float64Array(n)), swOn = t => { let k = ''; M.S.forEach((s, id) => { k += s.at(t) ? 1 : 0; }); return k + '|' + [...M.blown].join(); };
  function stampBase(al, t, force){
    const A = mat(), put = (r, c, g) => { if (r >= 0 && c >= 0) A[r][c] += g; };
    for (let i = 0; i < N.n - 1; i++) A[i][i] += GMIN;
    for (const e of N.el){
      const a = ix(e.a), b = ix(e.b), j = br.get(e.id), G = g => { put(a, a, g); put(b, b, g); put(a, b, -g); put(b, a, -g); };
      if (e.t === 'R'){ const s = M.S.get(e.id); G(s ? (s.at(t) ? 1 / RON : al ? 1 / ROFF : 0) : M.blown.has(e.id) ? 1 / ROFF : 1 / e.val); continue; }
      if (e.t === 'C'){ if (force && force.has(e.id)) G(1e6); else if (al) G(e.val * al); continue; }
      if (e.t === 'I') continue;
      if (e.t === 'G' || e.t === 'F'){ const q = N.ctrls[e.cv], k = e.k * (q.kind === 'v' ? 1 : 1 / q.c.val), p = ix(q.c.a), m = ix(q.c.b); put(a, p, k); put(a, m, -k); put(b, p, -k); put(b, m, k); continue; }
      put(a, j, 1); if (e.t !== 'OA') put(b, j, -1);
      if (e.t === 'OA') continue;
      if (e.t === 'L' && e.xf){ const x = e.xf, o = br.get(x.mate), pr = x.side === 1;
        if (force && force.has(e.id)){ A[j][j] = 1; continue; }
        if (x.ideal){ if (!al){ put(j, a, 1); put(j, b, -1); A[j][j] -= 1e-9; } else if (pr){ const m = N.el.find(q => q.id === x.mate); put(j, a, 1); put(j, b, -1); put(j, ix(m.a), -x.n); put(j, ix(m.b), x.n); } else { A[j][j] = 1; A[j][o] = x.n; } }
        else { put(j, a, 1); put(j, b, -1); A[j][j] -= e.val * al; A[j][o] -= x.M * al; if (!al) A[j][j] -= 1e-9; } continue; }
      if (e.t === 'L'){ if (force && force.has(e.id)){ A[j][j] = 1; continue; } put(j, a, 1); put(j, b, -1); A[j][j] -= al ? e.val * al : 1e-9; continue; }
      put(j, a, 1); put(j, b, -1); if (DEP[e.t]){ const q = N.ctrls[e.cv], k = e.k * (q.kind === 'v' ? 1 : 1 / q.c.val); put(j, ix(q.c.a), -k); put(j, ix(q.c.b), k); }
    }
    return A;
  }
  // st: {t, al, be: Map(id → value), x (guess), dc, force: Map(id → x)}
  return function solve(q){
    const {t, al, be, dc, force} = q, k = al + '/' + (dc ? 'dc' : '') + (force ? 'f' : '') + swOn(dc ? -1 : t), G = q.gmin || 0;
    if (k !== key){ base = stampBase(al, dc ? -1 : t, force); key = k; fact = null; uns = null; }
    const rhs = new Float64Array(n), add = (r, v) => { if (r >= 0) rhs[r] += v; };
    for (const e of N.el){ const a = ix(e.a), b = ix(e.b), j = br.get(e.id), s = M.src.get(e.id);
      if (e.t === 'V') rhs[j] = (q.ramp == null ? 1 : q.ramp) * (s ? (dc ? s.dc : s.at(t)) : e.val); else if (e.t === 'I'){ const v = (q.ramp == null ? 1 : q.ramp) * (s ? (dc ? s.dc : s.at(t)) : e.val); add(a, -v); add(b, v); }
      else if (e.t === 'C'){ const v = force && force.has(e.id) ? -1e6 * force.get(e.id) : al ? e.val * be.get(e.id) : 0; add(a, -v); add(b, v); }
      else if (e.t === 'L'){ if (force && force.has(e.id)) rhs[j] = force.get(e.id); else if (al && e.xf && !e.xf.ideal) rhs[j] = e.val * be.get(e.id) + e.xf.M * be.get(e.xf.mate); else if (al && !e.xf) rhs[j] = e.val * be.get(e.id); } }
    const nl = N.nl.length, oa = M.OA.length; let x = q.x || new Float64Array(n), v = new Float64Array(N.n); const setV = () => { for (let i = 0; i < N.n; i++){ const j = ix(i); v[i] = j < 0 ? 0 : x[j]; } }, flips = new Map(); setV();
    const oaRow = (A, b, o) => { const j = br.get(o.e.id), r = A[j], a = ix(o.e.a), p = ix(o.e.p), m = ix(o.e.n); r.fill(0); if (a < 0){ r[j] = 1; b[j] = 0; return; } r[a] = 1;
      if (o.st === 'hi') b[j] = o.hi; else if (o.st === 'lo') b[j] = o.lo; else if (o.st === 'up' || o.st === 'dn'){ r[a] = al; b[j] = (o.st === 'up' ? o.sr : -o.sr) - be.get(o.e.id); }
      else if (o.w && al){ r[a] = al + o.w / 2e5; if (p >= 0) r[p] -= o.w; if (m >= 0) r[m] += o.w; b[j] = o.w * o.vos - be.get(o.e.id); } else { const K = o.w ? 2e5 : A0; if (p >= 0) r[p] -= K; if (m >= 0) r[m] += K; b[j] = K * o.vos; } };
    const unstable = () => { const r = M.OA.map(o => { const a = ix(o.e.a); if (a < 0) return 0; const A = base.map(q0 => Float64Array.from(q0)); if (nl) N.nl.forEach(d => stampNL(A, null, d, v, {lim: 0}, true)); if (G) for (let i = 0; i < N.n - 1; i++) A[i][i] += G; const b = new Float64Array(n); M.OA.forEach(p => { const j = br.get(p.e.id), g = ix(p.e.a); A[j].fill(0); if (g < 0) A[j][j] = 1; else A[j][g] = 1; if (p === o) b[j] = 1; }); const F = lu(A); if (!F) return 0; const y = luSolve(F, b), z = i => i < 0 ? 0 : y[i]; return z(ix(o.e.p)) - z(ix(o.e.n)); }); return r; };
    if (oa && (!uns || nl)) uns = unstable(); if (oa) M.OA.forEach((o, i) => { o.pos = uns[i] > 1e-5; if (o.pos && o.st === 'lin') o.st = 'hi'; if (o.pos && !isFinite(o.hi)) throw new Error(`${o.e.lab} has positive feedback (a comparator or an oscillator): type its + and − supply voltages.`); });
    for (let it = 0; it < 120; it++){
      const st = {lim: 0}; let F = fact;
      if (nl || oa || !F){ const A = base.map(r => Float64Array.from(r)), b = Float64Array.from(rhs); if (G) for (let i = 0; i < N.n - 1; i++) A[i][i] += G; if (nl) N.nl.forEach(d => stampNL(A, b, d, v, st)); M.OA.forEach(o => oaRow(A, b, o)); F = lu(A); if (!F) return null; if (!nl && !oa) fact = F; q.b = b; } else q.b = rhs;
      const y = luSolve(F, q.b); let ch = 0; const lax = it < 12 ? 1 : Math.min(2e3, 10 ** ((it - 12) / 8)); for (let i = 0; i < n; i++){ if (!isFinite(y[i])) return null; const tol = i < N.n - 1 ? 1e-6 + 1e-6 * Math.abs(y[i]) : 1e-9 + 1e-6 * Math.abs(y[i]); ch = Math.max(ch, Math.abs(y[i] - x[i]) / tol / lax); } x = y; setV();
      let fl = false; M.OA.forEach(o => { const vo = v[o.e.a], e = v[o.e.p] - v[o.e.n] + o.vos, was = o.st, slope = al && o.w ? al * vo + be.get(o.e.id) : 0, x0 = q.prev ? q.prev.get(o.e.id) : 0; let s = was; const mv = o.sr < Infinity && al;
        if (o.pos){ const up = e > 0; if (was === 'hi' && !up) s = mv ? 'dn' : 'lo'; else if (was === 'lo' && up) s = mv ? 'up' : 'hi'; else if (was === 'up') s = !up ? 'dn' : vo > o.hi ? 'hi' : was; else if (was === 'dn') s = up ? 'up' : vo < o.lo ? 'lo' : was; }
        else if (was === 'lin'){ if (vo > o.hi) s = 'hi'; else if (vo < o.lo) s = 'lo'; else if (mv && o.w && slope > o.sr * (1 + 1e-9)) s = 'up'; else if (mv && o.w && slope < -o.sr * (1 + 1e-9)) s = 'dn'; }
        else if (was === 'hi'){ if (o.w && al ? o.w * e - (al * o.hi + be.get(o.e.id)) < 0 : A0 * e < o.hi) s = 'lin'; } else if (was === 'lo'){ if (o.w && al ? o.w * e - (al * o.lo + be.get(o.e.id)) > 0 : A0 * e > o.lo) s = 'lin'; }
        else if (was === 'up') s = vo > o.hi ? 'hi' : o.w * e < o.sr ? 'lin' : was; else if (was === 'dn') s = vo < o.lo ? 'lo' : o.w * e > -o.sr ? 'lin' : was;
        if (s !== was){ const c = (flips.get(o) || 0) + 1; flips.set(o, c); if (c < 8){ o.st = s; fl = true; } } });
      if (!fl && ch < 1 && st.lim < 1e-6 * lax) return x; if (!fl && !nl && it > 1) return x;
    }
    return null;
  };
  function stampNL(A, b, d, v, st, probe){ const keep = probe && d.last && [...d.last], L = devStamp(d, v, st); if (keep) d.last = keep; for (const [p, q, i0, G] of L){ const a = ix(p), c = ix(q); for (const [k, g] of G){ const j = ix(k); if (j < 0) continue; if (a >= 0) A[a][j] += g; if (c >= 0) A[c][j] -= g; } if (b){ if (a >= 0) b[a] -= i0; if (c >= 0) b[c] += i0; } } }
}

const GA = 2 - Math.SQRT2;
function run(D, T, m, nOut, zero){
  const M = model(D); if (M.err != null) throw new Error(M.err || 'empty'); const {N, ix, br} = M, solve = solver(M), vd = (x, e) => { const a = ix(e.a), b = ix(e.b); return (a < 0 ? 0 : x[a]) - (b < 0 ? 0 : x[b]); };
  const states = [...M.C.map(e => ({id: e.id, get: x => vd(x, e)})), ...M.L.map(e => ({id: e.id, get: x => x[br.get(e.id)]})), ...M.OA.filter(o => o.w).map(o => ({id: o.e.id, get: x => { const a = ix(o.e.a); return a < 0 ? 0 : x[a]; }}))];
  // t < 0: steady state, or empty C and L; then the given initial values
  const be0 = new Map(), snap = () => N.nl.forEach(d => { if (d.last) d.last = [0, 0]; }), force = new Map(); let x = null, dcOk = true;
  if (zero) [...M.C, ...M.L].forEach(e => force.set(e.id, 0));
  const tryDC = f => { let y = solve({t: -1, al: 0, be: be0, dc: true, force: f}); if (y) return y; snap(); let g = 1e-2, z = null; while (g > 1e-13){ const w = solve({t: -1, al: 0, be: be0, dc: true, force: f, gmin: g, x: z}); if (!w) break; z = w; g /= 10; } y = z && solve({t: -1, al: 0, be: be0, dc: true, force: f, x: z}); if (y) return y; snap(); z = null; for (let r = .02; r <= 1.0001; r += .02){ const w = solve({t: -1, al: 0, be: be0, dc: true, force: f, x: z, ramp: r}); if (!w) return null; z = w; } return z; };
  x = tryDC(force.size ? force : null); if (!x || states.some(s => Math.abs(s.get(x)) > 1e8)){ dcOk = false; [...M.C, ...M.L].forEach(e => { if (!force.has(e.id)) force.set(e.id, 0); }); snap(); M.OA.forEach(o => { o.st = 'lin'; }); x = tryDC(force); if (!x) throw new Error('The circuit has no solution at t = 0: look for a loop of ideal voltage sources, or an ideal transformer or inductor straight across a DC source.'); }
  const X0 = new Map(states.map(s => [s.id, force.has(s.id) ? force.get(s.id) : s.get(x)])); M.ic.forEach((v, id) => X0.set(id, v)); let xs = X0, ds = new Map(states.map(s => [s.id, 0]));
  // the time grid: even output points plus every edge
  const bk = new Set([0]); M.src.forEach(s => s.br(T).forEach(t => bk.add(t))); M.S.forEach(s => s.br(T).forEach(t => bk.add(t))); const B = [...bk].filter(t => t >= 0 && t < T).sort((a, b) => a - b), out = {t: [], x: [], nl: []};
  const rec = t => { out.t.push(t); out.x.push(Float64Array.from(x)); out.nl.push(N.nl.map(d => d.t === 'Q' ? [d.ic, d.ib] : [d.i])); };
  const upd = (y, al, be) => { const nx = new Map(), nd = new Map(); states.forEach(s => { const v = s.get(y); nx.set(s.id, v); nd.set(s.id, al * v + be.get(s.id)); }); return [nx, nd]; };
  function step(t, h, bem, dep = 0){
    const eps = t + h * 1e-7, keepL = N.nl.map(d => d.last && [...d.last]), keepO = M.OA.map(o => o.st);
    const stage = (t1, al, be) => { const y = solve({t: Math.max(t1 - h * 1e-7, eps), al, be, x, prev: xs}); return y && [y, ...upd(y, al, be)]; };
    let r; if (bem){ const al = 1 / h, be = new Map(); xs.forEach((v, id) => be.set(id, -v * al)); r = stage(t + h, al, be); }
    else { const a1 = 2 / (GA * h), b1 = new Map(); xs.forEach((v, id) => b1.set(id, -a1 * v - ds.get(id))); const r1 = stage(t + GA * h, a1, b1); if (r1){ const a2 = (2 - GA) / ((1 - GA) * h), b2 = new Map(); xs.forEach((v, id) => b2.set(id, (-r1[1].get(id) / (GA * (1 - GA)) + (1 - GA) / GA * v) / h)); x = r1[0]; r = stage(t + h, a2, b2); } }
    if (r){ [x, xs, ds] = r; for (const [id, I] of M.fuse) if (!M.blown.has(id)){ const e = N.el.find(q => q.id === id); if (Math.abs(vd(x, e) / e.val) > I) M.blown.add(id); } return; }
    if (dep > 12) throw new Error(`The solution stopped converging at t = ${unit(t, 's').replace(/<[^>]*>/g, '')}. Check the values, or add a small resistance beside ideal parts.`); N.nl.forEach((d, i) => { if (d.last) d.last = keepL[i]; }); M.OA.forEach((o, i) => { o.st = keepO[i]; }); for (let k = 0; k < 4; k++) step(t + k * h / 4, h / 4, true, dep + 2);
  }
  let bi = 0, t = 0, fresh = true; const dt = T / nOut; rec(0);
  for (let i = 1; i <= nOut; i++){
    const t1 = i * dt; while (bi < B.length && B[bi] <= t + dt * 1e-9) { fresh = true; bi++; }
    const stops = []; while (bi < B.length && B[bi] < t1 - dt * 1e-9) stops.push(B[bi++]); stops.push(t1);
    for (const s of stops){ let a = t; const L = s - t; if (fresh){ const h = Math.min(L, dt) / m * 1e-3; step(a, h, true); step(a + h, h, true); a += 2 * h; fresh = false; if (i === 1 && t === 0) out.x[0] = Float64Array.from(x), out.nl[0] = N.nl.map(d => d.t === 'Q' ? [d.ic, d.ib] : [d.i]); }
      const k = Math.max(1, Math.ceil(m * (s - a) / dt - 1e-6)), h = (s - a) / k; for (let j = 0; j < k; j++) step(a + j * h, h, false); t = s; if (s !== t1) fresh = true; }
    t = t1; rec(t1);
  }
  return {M, out, dcOk, X0};
}

// ---------- names of everything that can be drawn ----------
function channels(D, r){
  const {M, out} = r, {N, ix, br, ref} = M, {ord, nm} = nodeNames(N, ref), ch = [], part = new Map((D.parts || []).map(p => [p.id, p])), at = (x, k) => { const j = ix(k); return j < 0 ? 0 : x[j]; }, mk = (key, id, lab, u, f) => ch.push({key, id, lab, u, y: Float64Array.from(out.x, (x, i) => f(x, i))}), S = l => sub(l);
  N.el.forEach(e => { const p = part.get(e.xf ? e.xf.id : Math.floor(e.id)) || {}, j = br.get(e.id), V = x => at(x, e.a) - at(x, e.b), id = e.xf ? e.xf.id : Math.floor(e.id);
    mk('v' + e.id, id, e.t === 'OA' ? `v<sub>out</sub>(${S(e.lab)})` : p.t === 'VM' ? S(e.lab) : `v(${S(e.lab)})`, 'V', e.t === 'OA' ? x => at(x, e.a) : V); if (p.t === 'VM' && e.val >= 1e12) return;
    const q = N.ctrls[e.cv], cv = q && (x => (at(x, q.c.a) - at(x, q.c.b)) * (q.kind === 'v' ? 1 : 1 / q.c.val)), s = M.src.get(e.id), G = M.S.get(e.id); let prev = null;
    const I = j != null ? x => x[j] : e.t === 'R' ? (G ? (x, i) => V(x) / (G.at(out.t[i] - 1e-12) ? RON : ROFF) : M.blown.has(e.id) ? x => Math.abs(V(x)) > RON * M.fuse.get(e.id) * 1.5 ? V(x) / ROFF : V(x) / RON : x => V(x) / e.val) : e.t === 'I' ? (x, i) => s.at(out.t[i]) : e.t === 'C' ? null : x => e.k * cv(x);
    if (I) mk('i' + e.id, id, p.t === 'AM' ? S(e.lab) : `i(${S(e.lab)})`, 'A', I); else { const y = ch[ch.length - 1].y, dt = out.t[1] - out.t[0]; mk('i' + e.id, id, `i(${S(e.lab)})`, 'A', (x, i) => e.val * (y[Math.min(i + 1, y.length - 1)] - y[Math.max(i - 1, 0)]) / dt / (i && i < y.length - 1 ? 2 : 1)); } });
  N.nl.forEach((d, k) => { const s = S(d.lab); if (d.t === 'D'){ mk('v' + d.id, d.id, `v(${s})`, 'V', x => at(x, d.a) - at(x, d.b)); mk('i' + d.id, d.id, `i(${s})`, 'A', (x, i) => out.nl[i][k][0]); } else if (d.t === 'Q'){ mk('v' + d.id, d.id, `v<sub>CE</sub>(${s})`, 'V', x => at(x, d.c) - at(x, d.e)); mk('b' + d.id, d.id, `v<sub>BE</sub>(${s})`, 'V', x => at(x, d.b) - at(x, d.e)); mk('i' + d.id, d.id, `i<sub>C</sub>(${s})`, 'A', (x, i) => (d.pnp ? -1 : 1) * out.nl[i][k][0]); mk('j' + d.id, d.id, `i<sub>B</sub>(${s})`, 'A', (x, i) => (d.pnp ? -1 : 1) * out.nl[i][k][1]); } else { mk('v' + d.id, d.id, `v<sub>DS</sub>(${s})`, 'V', x => at(x, d.d) - at(x, d.s)); mk('b' + d.id, d.id, `v<sub>GS</sub>(${s})`, 'V', x => at(x, d.g) - at(x, d.s)); mk('i' + d.id, d.id, `i<sub>D</sub>(${s})`, 'A', (x, i) => (d.pch ? -1 : 1) * out.nl[i][k][0]); } });
  ord.forEach(k => mk('n' + k, null, `v<sub>${nm[k]}</sub>`, 'V', x => at(x, k)));
  return {ch, nm, ref};
}
const nice = T => { const e = 10 ** Math.floor(Math.log10(T)), m = T / e; return (m <= 1.001 ? 1 : m <= 2.001 ? 2 : m <= 5.001 ? 5 : 10) * e; };
function autoT(D){ // enough periods of the slowest source, or five of the longest time constant
  const P = D.parts || [], fs = P.flatMap(p => (p.t === 'V' || p.t === 'I') && p.wf && !['dc', 'step'].includes(p.wf) ? [pv(p.fq, 50)] : p.t === 'SW' && pv(p.fq, 0) > 0 ? [pv(p.fq, 0)] : []).filter(f => f > 0), late = Math.max(0, ...P.flatMap(p => [p.t === 'SW' ? pv(p.t2, 0) : 0, p.wf ? pv(p.td, 0) : 0]));
  let tau = 0; const Cs = P.filter(p => p.t === 'C').map(p => pv(p.val, 0)), Ls = P.filter(p => p.t === 'L').map(p => pv(p.val, 0));
  try { const M = model({parts: P.map(p => p.t === 'SW' ? {...p, tog: false, t2: '', closed: p.tog ? !p.closed : !!p.closed} : p), wires: D.wires}), N = M.N; if (!M.err) for (const e of [...M.C, ...M.L.filter(q => !q.xf)]){ const V = X.variant(N, q => { q.nl = []; q.el = q.el.filter(z => !(z.t === 'C' && z !== e && z.id !== e.id) && z.t !== 'I').map(z => z.id === e.id ? {...z, t: 'I', val: 1} : z.t === 'L' ? {...z, t: 'R', val: 1e-6} : z.t === 'V' ? {...z, val: 0} : M.S.has(z.id) ? {...z, val: M.S.get(z.id).at(1e-15) ? RON : ROFF} : z); }), R = X.mna(V), r = R && Math.abs(R.Vd[e.id]); if (r > 0 && isFinite(r)){ const q = e.t === 'C' ? r * e.val : e.val / r; if (r < 1e8 && q < 1e4) tau = Math.max(tau, q); } } } catch (e){ /* keep the other estimates */ }
  if (Cs.length && Ls.length) tau = Math.max(tau, 1.2 * TAU * Math.sqrt(Math.max(...Cs) * Math.max(...Ls)));
  let T = fs.length ? Math.max(4 / Math.min(...fs), Math.min(5 * tau, 15 / Math.min(...fs))) : tau ? 5 * tau : late || 1e-3; if (late) T = Math.max(T, late * 1.6 + (fs.length ? 0 : tau * 2)); return nice(T);
}
const COL = ['--acc', '--g1', '--g2', '--sel', '--g3', '--ink'];
function scope(L, t, T){ // one panel for volts, one for amperes
  const W = 360, h = 130, size = c => { let m = 0; c.y.forEach(v => { m = Math.max(m, Math.abs(v)); }); return m; }, P = ['V', 'A'].flatMap(u => { const g = []; L.filter(c => c.u === u).map(c => [c, size(c)]).sort((a, b) => b[1] - a[1]).forEach(([c, m]) => { const q = g[g.length - 1]; if (q && q.m <= 8 * m) q.push(c); else g.push(Object.assign([c], {m})); }); return g; }), svg = []; let y0 = 8; const map = [];
  P.forEach(l => { let lo = Infinity, hi = -Infinity; l.forEach(c => c.y.forEach(v => { if (v < lo) lo = v; if (v > hi) hi = v; })); if (lo > 0 && lo < .4 * hi) lo = 0; if (hi < 0 && hi > .4 * lo) hi = 0; const sp = hi - lo; if (sp < 1e-6 * Math.max(Math.abs(hi), Math.abs(lo), 1e-9)){ const d = Math.max(Math.abs(hi) * .1, 1e-9); hi += d; lo -= d; } else { hi += sp * .05; lo -= sp * .05; } const Y = v => y0 + h * (hi - v) / (hi - lo), Xx = q => 50 + (W - 58) * q / T, u = l[0].u, raw = (hi - lo) / 4, e = 10 ** Math.floor(Math.log10(raw)), sN = [1, 2, 2.5, 5, 10].find(k => k * e >= raw) * e;
    for (let k = Math.ceil(lo / sN); k * sN <= hi; k++) svg.push(`<path d="M50 ${Y(k * sN).toFixed(1)}H${W - 8}" style="fill:none;opacity:${k ? .25 : .8}"/><text x="46" y="${(Y(k * sN) + 3).toFixed(1)}" text-anchor="end">${unit(k * sN, u, 3)}</text>`);
    svg.push(`<path d="M50 ${y0}V${y0 + h}" style="fill:none"/>`); l.forEach(c => { const n = c.y.length, st = Math.max(1, Math.floor(n / 700)); let d = '', py = 0; for (let i = 0; i < n; i += st){ const a = Y(c.y[i]); d += (i ? 'L' : 'M') + Xx(t[i]).toFixed(1) + ' ' + a.toFixed(1); py = a; } svg.push(`<path class="cv" d="${d}" style="fill:none;stroke:var(${c.c});stroke-width:1.9;stroke-linejoin:round"/>`); }); map.push({y0, h, lo, hi, l}); y0 += h + 12; });
  for (let k = 0; k <= 4; k++) svg.push(`<text x="${50 + (W - 58) * k / 4}" y="${y0 + 6}" text-anchor="${k === 4 ? 'end' : 'middle'}">${unit(T * k / 4, 's', 3)}</text>`);
  return `<svg class="eqv tplot escope" viewBox="0 0 ${W} ${y0 + 12}" role="img" aria-label="Waveforms">${svg.join('')}<path class="ecur" d="" style="fill:none;stroke-dasharray:3 3"/></svg>`;
}
function measure(y, t, P){ // over the last whole periods when the sources repeat, else over the whole record
  const n = y.length - 1, T = t[n]; let a = 0; if (P && T >= 2 * P){ const k = Math.max(1, Math.floor(T / P / 2)); a = Math.max(0, Math.round(n * (1 - k * P / T))); } let s = 0, q = 0, lo = y[a], hi = y[a]; for (let i = a; i < n; i++){ s += (y[i] + y[i + 1]) / 2; q += (y[i] * y[i] + y[i] * y[i + 1] + y[i + 1] * y[i + 1]) / 3; } for (let i = a; i <= n; i++){ lo = Math.min(lo, y[i]); hi = Math.max(hi, y[i]); }
  const mid = (lo + hi) / 2, cr = []; if (hi - lo > 1e-6 * Math.max(Math.abs(hi), Math.abs(lo), 1e-9)) for (let i = a + 1; i <= n; i++) if (y[i - 1] < mid && y[i] >= mid) cr.push(t[i - 1] + (t[i] - t[i - 1]) * (mid - y[i - 1]) / (y[i] - y[i - 1])); let f = NaN; if (cr.length > 1){ const g = cr.slice(1).map((c, i) => c - cr[i]), m = (cr[cr.length - 1] - cr[0]) / g.length; if (g.every(x => Math.abs(x - m) < .1 * m)) f = 1 / m; }
  return {min: lo, max: hi, mean: s / (n - a), rms: Math.sqrt(q / (n - a)), pp: hi - lo, f, end: y[n]};
}
function simulate(D, o = {}){
  const T = o.T > 0 ? o.T : autoT(D), out = []; if (!(D.parts || []).length) return {html: ''}; const M0 = model(D); if (M0.err != null) return {html: M0.err ? err(M0.err) : '', N: M0.N};
  let r, prev, em = NaN; const nOut = o.n || 2000, t0 = Date.now(), lim = o.ms || 700; let m = 1;
  const fs = [...M0.src.values(), ...M0.S.values()].map(s => s.f).filter(f => f > 0), fm = Math.max(0, ...fs); if (fm * T > nOut / 20) m = Math.min(8, Math.ceil(20 * fm * T / nOut)); if (fm * T > nOut / 4) return {html: err(`This record holds ${num(fm * T, 3)} cycles of the fastest source, too many to draw. Use a shorter time: about ${unit(nice(20 / fm), 's')}.`), N: M0.N, T};
  const cmp = (a, b) => { const k = a.out.x[0].length, d = []; for (let j = 0; j < Math.min(k, a.M.N.n - 1); j++){ let lo = 0, hi = 0; const e = []; for (let i = 0; i < a.out.x.length; i++){ const v = b.out.x[i][j]; lo = Math.min(lo, v); hi = Math.max(hi, v); e.push(Math.abs(v - a.out.x[i][j])); } e.sort((p, q) => p - q); d.push(e[Math.floor(.97 * (e.length - 1))] / Math.max(hi - lo, 1e-6)); } return Math.max(0, ...d); };
  try { prev = run(D, T, m, nOut, o.zero); for (;;){ const t1 = Date.now(); r = run(D, T, m * 2, nOut, o.zero); em = cmp(prev, r) / 3; m *= 2; const dt = Date.now() - t1; if (em < (o.tol || 5e-4) || Date.now() - t0 + 2.2 * dt > lim || m >= 256) break; prev = r; } }
  catch (e){ return {html: err(esc(e.message)), N: M0.N, T, fail: e.message}; }
  const {ch, nm, ref} = channels(D, r), N = r.M.N, t = r.out.t, P = fs.length ? 1 / Math.min(...fs) : 0, big = ch.find(c => c.u === 'V' && c.y.some(v => Math.abs(v) > 5e4)), kinds = new Map((D.parts || []).map(p => [p.id, p.t]));
  // what to draw: the chosen curves, or the meters, or the storage elements, plus the selected part
  let pick = (o.show || []).filter(k => ch.some(c => c.key === k)); if (!pick.length){ const by = f => ch.filter(c => c.id != null && f(kinds.get(c.id), c)).map(c => c.key), nV = by((k, c) => k === 'VM' || (k === 'AM' && c.u === 'A')); pick = nV.length ? [...by((k, c) => (k === 'V' && c.u === 'V' && r.M.src.get(c.id).f > 0)).slice(0, 1), ...nV] : [...by((k, c) => (k === 'V' && c.u === 'V' && r.M.src.get(c.id).f > 0)).slice(0, 1), ...by((k, c) => (k === 'C' && c.u === 'V') || (k === 'L' && c.u === 'A') || (k === 'OA' && c.u === 'V'))]; const src = k => kinds.get((ch.find(c => c.key === k) || {}).id) === 'V'; if (!pick.some(k => !src(k)) || N.nl.some(d => d.t !== 'D')) pick = [...pick.filter(src), ...ch.filter(c => c.id == null && !ch.some(q => pick.includes(q.key) && src(q.key) && q.y.every((v, i) => Math.abs(v - c.y[i]) < 1e-6 * (1 + Math.abs(v)))) && Math.max(...c.y) - Math.min(...c.y) > 1e-9).slice(-3).map(c => c.key), ...pick.filter(k => !src(k))]; if (!pick.length) pick = ch.filter(c => c.id == null).map(c => c.key); pick = [...new Set(pick)].slice(0, 5); }
  if (o.target) ch.filter(c => c.id === o.target).slice(0, 2).forEach(c => { if (!pick.includes(c.key)) pick.push(c.key); });
  const L = pick.slice(0, 8).map((k, i) => ({...ch.find(c => c.key === k), c: COL[i % COL.length]})), meas = L.map(c => ({c, ...measure(c.y, t, P)}));
  out.push(H('Waveforms', `<div class="eqvs"><div>${scope(L, t, T)}<div class="eleg"><span class="etim mut">Move over the curves to read them</span>${L.map(c => `<span><i style="background:var(${c.c})"></i>${c.lab} <b data-k="${c.key}"></b></span>`).join('')}</div></div></div>` + `<details class="echs"><summary>Choose the curves</summary><div class="echl">${ch.map(c => `<label><input type="checkbox" data-ch="${c.key}" ${pick.includes(c.key) ? 'checked' : ''}> ${c.lab}</label>`).join('')}</div></details>`));
  const w = P && T >= 2 * P; out.push(H('Measurements', note(w ? `Over the last ${Math.max(1, Math.floor(T / P / 2)) === 1 ? 'period' : num(Math.floor(T / P / 2)) + ' periods'} of the slowest source, after most of the start has died away.` : 'Over the whole record.') + `<table class="t rt emeas"><thead><tr><th></th><th>max</th><th>min</th><th>mean</th><th>RMS</th><th>peak-to-peak</th><th>${w ? 'frequency' : 'at the end'}</th></tr></thead><tbody>${meas.map(q => { const u = x => unit(Math.abs(x) < 1e-7 * Math.max(Math.abs(q.max), Math.abs(q.min)) ? 0 : x, q.c.u, 4); return `<tr><td>${q.c.lab}</td><td>${u(q.max)}</td><td>${u(q.min)}</td><td>${u(q.mean)}</td><td>${u(q.rms)}</td><td>${u(q.pp)}</td><td>${w ? isFinite(q.f) ? unit(q.f, 'Hz') : '—' : u(q.end)}</td></tr>`; }).join('')}</tbody></table>`));
  const st = [...r.M.C, ...r.M.L.filter(e => !e.xf)]; if (st.length) out.push(H('Start', eqd(st.map(e => `${e.t === 'C' ? 'v' : 'i'}<sub>${esc(e.lab)}</sub>(0) = <b>${unit(Math.abs(r.X0.get(e.id)) < 1e-9 ? 0 : r.X0.get(e.id), e.t === 'C' ? 'V' : 'A')}</b>`).join(', &nbsp; ')) + note(o.zero ? 'Every C and L starts empty.' : r.dcOk ? 'The DC steady state before t = 0 (each source at its DC value), unless a box gives the initial value.' : 'There is no DC steady state before t = 0, so every C and L starts empty.')));
  const how = ['The simulator steps the exact circuit equations through time (TR-BDF2 method with Newton iterations).']; if (N.nl.some(d => d.t === 'D' && !d.exp)) how.push('Diodes follow the exponential law, set so that they drop V<sub>F</sub> at 10 mA.'); if (N.nl.some(d => d.t === 'Q')) how.push('BJTs use the Ebers–Moll model with your β, and V<sub>BE</sub> at I<sub>C</sub> = 1 mA.'); if (N.nl.some(d => d.t === 'M')) how.push('MOSFETs use the square law, without the body diode.'); if (r.M.S.size) how.push('A closed switch is 1 mΩ and an open one 10 GΩ.'); if (r.M.blown.size) how.push(`<b class="err">The fuse ${[...r.M.blown].map(id => sub(N.el.find(e => e.id === id).lab)).join(', ')} blows during the record.</b>`);
  out.push(note(how.join(' ')) + note(em < 5e-3 ? `Halving the time step once more changes the curves by less than ${num(Math.max(em * 300, .01), 1)} %.` : `<b class="err">The curves still change by about ${num(em * 300, 2)} % when the step is halved. Use a shorter time for a sharper picture.</b>`) + (big ? err('A voltage passes 50 kV. If that is not expected: an op-amp may have no supply voltages, or an inductor is being cut off with no path for its current.') : ''));
  return {html: (N.warn ? note(N.warn) : '') + out.join(''), N, nm, ref, sim: true, T, t, ch, L, meas, em, pick, blown: [...r.M.blown]};
}
Object.assign(X, {simulate, wave, WF, autoT, simRun: run});
if (typeof module !== 'undefined' && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
