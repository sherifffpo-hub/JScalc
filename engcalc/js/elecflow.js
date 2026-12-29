/* Moving charge on a circuit drawing: the current in every piece of wire and through every part, at every moment.
   flowGeo(D) gives the lines the charge runs along (chains), flowRun(D, …) steps the circuit through time with the simulator.
   Adds to EC.esolve. No DOM; js/elecanim.js draws it. */
(function(root){
'use strict';
const NODE = typeof module !== 'undefined' && module.exports, X = NODE ? require('./elecsim.js') : root.EC.esolve;
const {parseVal, build} = X, K = p => p.x + ',' + p.y, on = (p, [a, b]) => a.x === b.x ? p.x === a.x && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y) : p.y === a.y && p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x);
const ZIG = [[0, -40], [0, -24], [8, -20], [-8, -12], [8, -4], [-8, 4], [8, 12], [-8, 20], [0, 24], [0, 40]], arcs = (x, y0, rx, ry, n) => Array.from({length: n * 6 + 1}, (_, i) => [x + rx * Math.abs(Math.sin(Math.PI * i / 6)), y0 + ry * 2 * n * i / (n * 6)]);
const COIL = [[0, -40], ...arcs(0, -24, 6, 6, 4), [0, 40]], WIND = [[-40, -40], [-16, -40], ...arcs(-16, -30, 7, 7.5, 4), [-16, 40], [-40, 40]];
// the lines inside a part: [from, to, points, current]. from/to: pin number or a name inside the part
function inside(p, gap){
  const S = i => p.id + '' + i, k = p.look || '';
  switch (p.t){
    case 'R': return [[0, 1, ['lamp', 'motor', 'spk', 'heat'].includes(k) ? [[0, -40], [0, 40]] : ZIG, 'x']];
    case 'L': return [[0, 1, COIL, 'x']];
    case 'C': return [[0, S('p'), [[0, -40], [0, -8]], 'x'], [S('q'), 1, [[0, 8], [0, 40]], 'x']];
    case 'SW': return gap ? [[0, S('p'), [[0, -40], [0, -16]], 'x'], [S('q'), 1, [[0, 16], [0, 40]], 'x']] : [[0, 1, [[0, -40], [0, -16], [5, -16], [0, 16], [0, 40]], 'x']];
    case 'FU': return gap ? [[0, S('p'), [[0, -40], [0, -14]], 'x'], [S('q'), 1, [[0, 14], [0, 40]], 'x']] : [[0, 1, [[0, -40], [0, 40]], 'x']];
    case 'POT': return [[0, S('j'), [...ZIG.slice(0, 5), [0, 0]], 'aw'], [S('j'), 1, [[0, 0], ...ZIG.slice(5)], 'wb'], [S('j'), 2, [[0, 0], [40, 0]], 'w']];
    case 'XF': return [[0, 1, WIND, 'p'], [2, 3, WIND.map(([x, y]) => [-x, y]), 's']];
    case 'Q': return [[1, S('j'), [[0, -40], [0, -22], [-14, -7], [-14, 0]], 'c'], [0, S('j'), [[-40, 0], [-14, 0]], 'b'], [S('j'), 2, [[-14, 0], [-14, 7], [0, 22], [0, 40]], 'e']];
    case 'M': return [[1, 2, [[0, -40], [0, -14], [-12, -14], [-12, 14], [0, 14], [0, 40]], 'x']];
    case 'OA': return [[S('j'), 2, [[50, 0], [80, 0]], 'o']];
    default: return X.TWO[p.t] ? [[0, 1, [[0, -40], [0, 40]], 'x']] : [];
  }
}
function flowGeo(D, o = {}){
  const closed = o.closed || (p => !!p.closed), blown = o.blown || new Set(), parts = D.parts || [], pts = new Map(), add = q => { if (!pts.has(K(q))) pts.set(K(q), {x: q.x, y: q.y}); };
  const pins = parts.map(p => X.pinsOf(p)); pins.forEach(q => q.forEach(add)); const segs = []; (D.wires || []).forEach(w => X.wireSegs(w).forEach(s => { segs.push(s); add(s[0]); add(s[1]); }));
  const E = [], seen = new Set(); // edges: {a, b, pts, cur: [part id, name] | null}
  segs.forEach(s => { const L = [...pts.values()].filter(q => on(q, s)).sort((p, q) => p.x - q.x || p.y - q.y); for (let i = 1; i < L.length; i++){ const a = K(L[i - 1]), b = K(L[i]); if (seen.has(a + '|' + b)) continue; seen.add(a + '|' + b); E.push({a, b, pts: [L[i - 1], L[i]], len: Math.abs(L[i].x - L[i - 1].x) + Math.abs(L[i].y - L[i - 1].y)}); } });
  const nW = E.length, inj = new Map(), put = (v, id, name, s) => { if (!inj.has(v)) inj.set(v, []); inj.get(v).push([id, name, s]); };
  parts.forEach((p, i) => inside(p, p.t === 'SW' ? !closed(p) : blown.has(p.id)).forEach(([a, b, L, name]) => { const v = q => typeof q === 'number' ? K(pins[i][q]) : q, fx = p.flip && ['Q', 'M', 'POT', 'XF'].includes(p.t) ? -1 : 1;
    E.push({a: v(a), b: v(b), pts: L.map(([x, y]) => { const [q, r] = X.rot(x * fx, y, p.rot || 0); return {x: p.x + q, y: p.y + r}; }), cur: [p.id, name], part: p.id}); if (typeof a === 'number') put(v(a), p.id, name, -1); if (typeof b === 'number') put(v(b), p.id, name, 1); }));
  // wires joined into nets; the ground symbols are one more point with short links to every ground pin
  const V = [...pts.keys()], gnd = parts.map((p, i) => p.t === 'GND' ? K(pins[i][0]) : null).filter(Boolean), link = E.slice(0, nW).map((e, i) => ({a: e.a, b: e.b, g: 1 / Math.max(1, e.len), i})); if (gnd.length){ V.push('gnd'); [...new Set(gnd)].forEach(k => link.push({a: k, b: 'gnd', g: .1, i: -1})); }
  const nb = new Map(V.map(k => [k, []])); link.forEach(l => { nb.get(l.a).push(l); nb.get(l.b).push(l); }); const done = new Set(), nets = [];
  V.forEach(k => { if (done.has(k)) return; const c = [k]; done.add(k); for (let i = 0; i < c.length; i++) nb.get(c[i]).forEach(l => { const q = l.a === c[i] ? l.b : l.a; if (!done.has(q)){ done.add(q); c.push(q); } }); if (c.length < 2) return;
    const g = c.includes('gnd') ? 'gnd' : c[0], F = c.filter(q => q !== g), ix = new Map(F.map((q, i) => [q, i])), n = F.length, A = F.map((_, i) => { const r = new Float64Array(2 * n); r[n + i] = 1; return r; }), L = link.filter(l => ix.has(l.a) || ix.has(l.b));
    L.forEach(l => { const a = ix.get(l.a), b = ix.get(l.b); if (a != null) A[a][a] += l.g; if (b != null) A[b][b] += l.g; if (a != null && b != null){ A[a][b] -= l.g; A[b][a] -= l.g; } });
    for (let c0 = 0; c0 < n; c0++){ let p = c0; for (let r = c0 + 1; r < n; r++) if (Math.abs(A[r][c0]) > Math.abs(A[p][c0])) p = r; [A[c0], A[p]] = [A[p], A[c0]]; const d = A[c0][c0]; for (let k2 = c0; k2 < 2 * n; k2++) A[c0][k2] /= d; for (let r = 0; r < n; r++){ const f = A[r][c0]; if (r === c0 || !f) continue; for (let k2 = c0; k2 < 2 * n; k2++) A[r][k2] -= f * A[c0][k2]; } }
    // the share of each current that enters the net in each piece of wire
    const J = F.flatMap((q, i) => (inj.get(q) || []).map(z => [i, ...z])); L.forEach(l => { if (l.i < 0) return; const a = ix.get(l.a), b = ix.get(l.b), W = new Map(); J.forEach(([i, id, name, s]) => { const w = l.g * s * ((a == null ? 0 : A[a][n + i]) - (b == null ? 0 : A[b][n + i])); if (Math.abs(w) > 1e-9){ const k3 = id + '|' + name; W.set(k3, (W.get(k3) || 0) + w); } }); E[l.i].mix = [...W].filter(z => Math.abs(z[1]) > 1e-7); }); nets.push(c); });
  // pieces in a row carry the same current: one line, so a charge travels it from end to end
  const at = new Map(), touch = (v, i) => { if (!at.has(v)) at.set(v, []); at.get(v).push(i); }; E.forEach((e, i) => { touch(e.a, i); touch(e.b, i); }); const G = new Set(gnd), used = new Set(), chains = [];
  const grow = (i, v) => { const L = []; for (;;){ const q = at.get(v); if (G.has(v) || q.length !== 2) break; const j = q[0] === i ? q[1] : q[0]; if (used.has(j) || j === i) break; used.add(j); const f = E[j].a === v; L.push([j, f]); v = f ? E[j].b : E[j].a; i = j; } return L; };
  E.forEach((e, i) => { if (used.has(i)) return; used.add(i); const L = [...grow(i, e.a).reverse().map(([j, f]) => [j, !f]), [i, true], ...grow(i, e.b)], P = []; L.forEach(([j, f]) => { const q = f ? E[j].pts : [...E[j].pts].reverse(); q.forEach(z => { const l = P[P.length - 1]; if (!l || Math.abs(l.x - z.x) + Math.abs(l.y - z.y) > 1e-6) P.push(z); }); });
    // the current is read from a part on the line when there is one, else from the wire
    const own = L.find(([j]) => E[j].cur) || L[0], ed = E[own[0]], s = own[1] ? 1 : -1; let len = 0; for (let k = 1; k < P.length; k++) len += Math.hypot(P[k].x - P[k - 1].x, P[k].y - P[k - 1].y); chains.push({pts: P, len, mix: (ed.cur ? [[ed.cur.join('|'), 1]] : ed.mix || []).map(([k, w]) => [k, w * s]), parts: L.map(([j]) => E[j].part).filter(Boolean)}); });
  return {E, chains, nets};
}
// current of a chain from the currents of the parts
const flowOf = (c, I) => c.mix.reduce((s, [k, w]) => s + w * (I.get(k) || 0), 0);

// the drawing as the simulator needs it: live switch positions, values of C and L to start from, AC sources as sines
function flowDraw(D, o = {}){
  return {wires: D.wires || [], parts: (D.parts || []).map(p => {
    if (p.t === 'SW') return {...p, closed: o.closed ? !!o.closed(p) : !!p.closed, tog: false, t2: '', fq: o.waves ? p.fq : ''};
    if (p.t === 'FU') return o.waves ? p : {...p, rating: ''}; // elsewhere the answers only say that it would blow
    if (p.t === 'C' || p.t === 'L') return o.ic && o.ic.has(p.id) ? {...p, ic: String(o.ic.get(p.id))} : p;
    if ((p.t === 'V' || p.t === 'I') && !p.model){ if (o.ac){ const own = p.wf === 'sin' || (D.parts || []).some(q => X.NL[q.t]); return {...p, wf: 'sin', fq: String(o.f), td: '', ph: String((parseVal(p.ph) || 0) + 90), ...(own ? {amp: p.amp || '0'} : {amp: String((parseVal(p.val) || 0) * (o.rms ? Math.SQRT2 : 1)), val: '0'})}; } return o.waves ? p : {...p, wf: 'dc'}; }
    return p; })};
}
/* → {frames: [Map(part|name → A)], volts: [Map(part → V)], T, every, steady, end: Map(C or L → value), blown} or null.
   every: the record repeats with the sources, so the next one starts where this one ends. */
function flowRun(D, o = {}){
  const d = flowDraw(D, o), P = d.parts; if (!P.length) return null;
  const num = x => { const v = parseVal(x); return isFinite(v) ? v : 0; }, fs = P.flatMap(p => (p.t === 'V' || p.t === 'I') && p.wf && !['dc', 'step'].includes(p.wf) ? [num(p.fq) || 50] : p.t === 'SW' && num(p.fq) > 0 ? [num(p.fq)] : []), still = !fs.length && !(o.waves && P.some(p => p.wf === 'step')), sto = P.some(p => p.t === 'C' || p.t === 'L' || p.t === 'XF' || (p.t === 'OA' && num(p.gbw) > 0));
  const f0 = fs.length ? Math.min(...fs) : 0, f1 = fs.length ? Math.max(...fs) : 0, T = f0 ? 2 / f0 : sto || !still ? X.autoT(d) : 1e-3, n = still && !sto ? 2 : Math.min(900, Math.max(160, Math.ceil(f0 ? 48 * f1 * T : 0)));
  let r; try { r = X.simRun(d, T, still && !sto ? 1 : 2, n); } catch (e){ return null; }
  const {M, out} = r, {N, ix, br} = M, V = (x, k) => { const j = ix(k); return j < 0 ? 0 : x[j]; }, kind = new Map(P.map(p => [p.id, p])), frames = [], volts = [], X1 = out.x.length;
  let vmax = 0; out.x.forEach(x => { for (let i = 0; i < N.n - 1; i++) vmax = Math.max(vmax, Math.abs(x[i])); });
  const floor = Math.max(1e-12, vmax * 3e-9), z = v => Math.abs(v) < floor ? 0 : v;
  for (let i = 0; i < X1; i++){ const x = out.x[i], I = new Map(), U = new Map(), t = out.t[i];
    N.el.forEach(e => { const u = V(x, e.a) - V(x, e.b), j = br.get(e.id), id = e.xf ? e.xf.id : Math.floor(e.id + 1e-9), p = kind.get(id) || {}; let c;
      if (j != null) c = x[j]; else if (e.t === 'R'){ const s = M.S.get(e.id); c = s ? (s.at(t ? t - 1e-12 : 0) ? u / 1e-3 : 0) : M.blown.has(e.id) && i === X1 - 1 ? 0 : p.t === 'VM' && e.val >= 1e12 ? 0 : u / e.val; } else if (e.t === 'I') c = M.src.get(e.id) ? M.src.get(e.id).at(t) : e.val;
      else if (e.t === 'C'){ const a = Math.max(0, i - 1), b = Math.min(X1 - 1, i + 1), w = q => V(out.x[q], e.a) - V(out.x[q], e.b); c = !i ? e.val * (w(1) - w(0)) / (out.t[1] - out.t[0]) : e.val * (w(b) - w(a)) / (out.t[b] - out.t[a]); if (still && !o.ic && !fs.length && Math.abs(w(X1 - 1) - w(0)) < 1e-6 * Math.max(1e-6, vmax)) c = 0; }
      else { const q = N.ctrls[e.cv]; c = e.k * (V(x, q.c.a) - V(x, q.c.b)) * (q.kind === 'v' ? 1 : 1 / q.c.val); }
      c = z(c); if (e.t === 'OA') I.set(id + '|o', -c); else if (p.t === 'POT') I.set(id + '|' + (e.id - id < .15 ? 'aw' : 'wb'), c); else if (e.xf) I.set(id + '|' + (e.xf.side === 1 ? 'p' : 's'), c); else I.set(id + '|x', c); if (!e.xf) U.set(id, u); });
    N.nl.forEach((q, k) => { const L = out.nl[i][k]; if (q.t === 'D'){ I.set(q.id + '|x', z(L[0])); U.set(q.id, V(x, q.a) - V(x, q.b)); } else if (q.t === 'Q'){ I.set(q.id + '|c', z(L[0])); I.set(q.id + '|b', z(L[1])); I.set(q.id + '|e', z(L[0]) + z(L[1])); } else I.set(q.id + '|x', z((q.pch ? -1 : 1) * L[0])); });
    P.forEach(p => { if (p.t === 'POT') I.set(p.id + '|w', (I.get(p.id + '|aw') || 0) - (I.get(p.id + '|wb') || 0)); }); frames.push(I); volts.push(U); }
  // the capacitor current follows from the others around it, so the first instants agree with the resistors
  const end = new Map(); [...M.C, ...M.L.filter(e => !e.xf)].forEach(e => end.set(e.id, e.t === 'C' ? V(out.x[X1 - 1], e.a) - V(out.x[X1 - 1], e.b) : out.x[X1 - 1][br.get(e.id)]));
  const at = i => { const m = new Map(); [...M.C, ...M.L.filter(e => !e.xf)].forEach(e => m.set(e.id, e.t === 'C' ? V(out.x[i], e.a) - V(out.x[i], e.b) : out.x[i][br.get(e.id)])); return m; };
  let peak = 0; frames.forEach(I => I.forEach(c => { peak = Math.max(peak, Math.abs(c)); })); const flat = frames.every((I, i) => !i || [...I].every(([k, c]) => Math.abs(c - frames[0].get(k)) <= 1e-3 * peak));
  return {frames, volts, t: out.t, T, f: f0, every: !!f0, steady: still && flat, end, at, peak, vmax, blown: new Set(M.blown)};
}
Object.assign(X, {flowGeo, flowRun, flowOf, flowDraw});
if (NODE) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
