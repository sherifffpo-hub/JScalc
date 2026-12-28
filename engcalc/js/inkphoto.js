/* Handwriting from a photo: picture → pen strokes, so the reader in ink.js works on paper as it does on the screen.
   1. ink mask: every pixel is compared with the paper around it (integral image), so shadows and uneven light do not matter;
      long thin ruled lines and small specks are taken out;
   2. thinning (Zhang–Suen) leaves lines one pixel wide;
   3. the lines are followed from end to end; where they cross, the straightest way on is taken, as a pen would.
   P.trace({data, width, height}) → {strokes: [{t, w, p: [[x, y, pressure]…]}], pen, dark} in the picture's own pixels. */
(function(root){
'use strict';
const NODE = typeof module !== 'undefined' && module.exports, P = {};

P.mask = ({data, width: w, height: h}) => {
  const n = w * h, g = new Float32Array(n);
  for (let i = 0; i < n; i++){ const k = i * 4, a = data[k + 3] / 255; g[i] = (data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114) * a + 255 * (1 - a); }
  // light writing on a dark board: turn it over
  const hist = new Uint32Array(256); for (let i = 0; i < n; i++) hist[g[i] | 0]++;
  let c = 0, med = 0; while (med < 255 && (c += hist[med]) < n / 2) med++;
  const dark = med < 95; if (dark) for (let i = 0; i < n; i++) g[i] = 255 - g[i];
  const box = (src, r) => { // mean over a (2r+1) square
    const W = w + 1, S = new Float64Array(W * (h + 1)), o = new Float32Array(n);
    for (let y = 0; y < h; y++){ let row = 0; for (let x = 0; x < w; x++){ row += src[y * w + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + row; } }
    for (let y = 0; y < h; y++){ const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1); for (let x = 0; x < w; x++){ const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1); o[y * w + x] = (S[y1 * W + x1] - S[y0 * W + x1] - S[y1 * W + x0] + S[y0 * W + x0]) / ((y1 - y0) * (x1 - x0)); } }
    return o;
  };
  const s = box(g, 1), R = Math.max(12, Math.round(Math.max(w, h) / 40)), m1 = box(g, R);
  // paper level: the local mean of what is not ink
  const p = new Float32Array(n); for (let i = 0; i < n; i++) p[i] = Math.max(s[i], m1[i]); const bg = box(p, R), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = bg[i] - s[i];
  // threshold between the noise of the paper and the ink (Otsu on the differences above the noise)
  const H = new Uint32Array(256); let tot = 0; for (let i = 0; i < n; i++) if (d[i] > 4){ H[Math.min(255, d[i] | 0)]++; tot++; }
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * H[i]; let sb = 0, wb = 0, best = 0, T = 24; for (let i = 0; i < 256; i++){ wb += H[i]; if (!wb || wb === tot) continue; sb += i * H[i]; const v = wb * (tot - wb) * (sb / wb - (sum - sb) / (tot - wb)) ** 2; if (v > best){ best = v; T = i; } }
  T = Math.max(14, Math.min(70, T * 0.85));
  const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = d[i] > T ? 1 : 0;
  return {m, w, h, dark};
};

// connected parts (8 neighbours): [{x0, y0, x1, y1, px: [indices]}]
P.parts = (m, w, h) => {
  const seen = new Uint8Array(m.length), out = [];
  for (let i = 0; i < m.length; i++){ if (!m[i] || seen[i]) continue; const px = [i]; seen[i] = 1; let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let k = 0; k < px.length; k++){ const q = px[k], x = q % w, y = (q - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++){ const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (m[j] && !seen[j]){ seen[j] = 1; px.push(j); } } }
    out.push({x0, y0, x1, y1, px}); }
  return out;
};
// ruled paper: rows (or columns) where the ink runs on for a large part of the picture are wiped, and writing that crossed them is kept
function unrule(M){
  const {m, w, h} = M, go = (len, wide, at) => { let hit = 0; const rows = []; for (let y = 0; y < wide; y++){ let on = 0; for (let x = 0; x < len; x++) if (m[at(x, y)] || y && m[at(x, y - 1)] || y + 1 < wide && m[at(x, y + 1)]) on++; rows.push(on > 0.6 * len); }
    for (let y = 0; y < wide; y++) if (rows[y]){ hit++; for (let x = 0; x < len; x++){ if (!m[at(x, y)]) continue; let up = 0, dn = 0; for (let k = 1; k < 9; k++){ if (y - k >= 0 && m[at(x, y - k)] && up === k - 1) up = k; if (y + k < wide && m[at(x, y + k)] && dn === k - 1) dn = k; } if (up + dn < 7) m[at(x, y)] = 2; } }
    if (hit) for (let i = 0; i < m.length; i++) if (m[i] === 2) m[i] = 0; return hit; };
  return go(w, h, (x, y) => y * w + x) + go(h, w, (y, x) => y * w + x);
}
P.thin = (m, w, h) => {
  const a = Uint8Array.from(m); for (let x = 0; x < w; x++) a[x] = a[(h - 1) * w + x] = 0; for (let y = 0; y < h; y++) a[y * w] = a[y * w + w - 1] = 0;
  let list = []; for (let i = 0; i < a.length; i++) if (a[i]) list.push(i);
  for (let more = true; more;){ more = false;
    for (let s = 0; s < 2; s++){ const del = [];
      for (const i of list){ const p2 = a[i - w], p3 = a[i - w + 1], p4 = a[i + 1], p5 = a[i + w + 1], p6 = a[i + w], p7 = a[i + w - 1], p8 = a[i - 1], p9 = a[i - w - 1], B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
        const A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2); if (A !== 1) continue;
        if (s ? p2 * p4 * p8 || p2 * p6 * p8 : p2 * p4 * p6 || p4 * p6 * p8) continue; del.push(i); }
      if (del.length){ more = true; for (const i of del) a[i] = 0; list = list.filter(i => a[i]); } } }
  // staircase corners: a pixel whose neighbours stay joined without it
  for (const i of list){ const n = a[i - w], e = a[i + 1], s = a[i + w], q = a[i - 1]; if (n && e && !a[i + w - 1] && !s && !q || e && s && !a[i - w - 1] && !n && !q || s && q && !a[i - w + 1] && !n && !e || q && n && !a[i + w + 1] && !s && !e) a[i] = 0; }
  return a;
};
const D8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
// skeleton → polylines
P.follow = (a, w, h, pen) => {
  const nb = i => { const x = i % w, y = (i - x) / w, o = []; for (const [dx, dy] of D8){ const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && a[Y * w + X]) o.push(Y * w + X); } return o; };
  const px = []; for (let i = 0; i < a.length; i++) if (a[i]) px.push(i);
  // crossings: groups of touching pixels with three or more ways out
  const node = new Map(), nodes = []; const deg = new Map(px.map(i => [i, nb(i).length]));
  for (const i of px){ if (deg.get(i) < 3 || node.has(i)) continue; const g = [i], id = nodes.length; node.set(i, id); for (let k = 0; k < g.length; k++) for (const j of nb(g[k])) if (deg.get(j) >= 3 && !node.has(j)){ node.set(j, id); g.push(j); } nodes.push({px: g, x: g.reduce((s, q) => s + q % w, 0) / g.length, y: g.reduce((s, q) => s + Math.floor(q / w), 0) / g.length, e: []}); }
  const used = new Set(), edges = [], XY = i => [i % w, Math.floor(i / w)];
  const walk = (from, i) => { const p = [i]; used.add(i); let prev = from, end = null; for (;;){ const nx = nb(i).filter(j => j !== prev); const N = nx.find(j => node.has(j) && !(p.length < 2 && node.get(j) === node.get(from))); if (N != null){ end = node.get(N); break; } const f = nx.find(j => !used.has(j) && !node.has(j)); if (f == null){ const back = p.length > 2 && nb(i).find(j => node.has(j)); if (back) end = node.get(back); break; } prev = i; i = f; used.add(i); p.push(i); } return {p, end}; };
  nodes.forEach((N, id) => N.px.forEach(q => nb(q).forEach(j => { if (node.has(j) || used.has(j)) return; const r = walk(q, j); edges.push({p: r.p.map(XY), a: id, b: r.end}); })));
  for (const i of px) if (!used.has(i) && !node.has(i) && deg.get(i) <= 1){ const r = walk(-1, i); edges.push({p: r.p.map(XY), a: null, b: r.end}); }
  for (const i of px) if (!used.has(i) && !node.has(i)){ const r = walk(-1, i); r.p.push(i); edges.push({p: r.p.map(XY), a: null, b: null}); } // closed loops
  // a thick crossing thins to two forks joined by a short bridge: make it one crossing again
  const to = nodes.map((_, i) => i), top = i => { while (to[i] !== i) i = to[i]; return i; };
  for (const e of edges) if (e.a != null && e.b != null && e.p.length < 1.3 * pen){ const a = top(e.a), b = top(e.b); if (a === b) continue; const A = nodes[a], B = nodes[b], n = A.px.length, m = B.px.length; A.x = (A.x * n + B.x * m) / (n + m); A.y = (A.y * n + B.y * m) / (n + m); A.px = A.px.concat(B.px); to[b] = a; e.dead = true; }
  for (const e of edges){ if (e.a != null) e.a = top(e.a); if (e.b != null) e.b = top(e.b); }
  // hairs left by thinning
  const live = edges.filter(e => !e.dead && !((e.a == null) !== (e.b == null) && e.p.length < Math.max(3, pen * 0.9)));
  live.forEach((e, k) => { if (e.a != null) nodes[e.a].e.push([k, 0]); if (e.b != null) nodes[e.b].e.push([k, 1]); });
  const dir = (e, end) => { const p = end ? e.p.slice().reverse() : e.p, k = Math.min(p.length - 1, Math.max(3, Math.round(pen * 2.5))), dx = p[k][0] - p[0][0], dy = p[k][1] - p[0][1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const link = new Map(), key = (k, s) => k * 2 + s;
  nodes.forEach(N => { const E = N.e.map(([k, s]) => ({k, s, d: dir(live[k], s)})), pairs = []; for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) pairs.push([E[i].d[0] * E[j].d[0] + E[i].d[1] * E[j].d[1], i, j]); const done = new Set(); pairs.sort((p, q) => p[0] - q[0]).forEach(([c, i, j]) => { if (c > (E.length === 2 ? 1 : -0.35) || done.has(i) || done.has(j)) return; done.add(i); done.add(j); const A = key(E[i].k, E[i].s), B = key(E[j].k, E[j].s); link.set(A, [B, N]); link.set(B, [A, N]); }); });
  const seen = new Set(), out = [];
  const run = (k, s) => { const pts = []; for (;;){ if (seen.has(k)) break; seen.add(k); const e = live[k]; pts.push(...(s ? e.p.slice().reverse() : e.p)); const L = link.get(key(k, s ? 0 : 1)); if (!L){ const N = s ? e.a : e.b; if (N != null) pts.push([nodes[N].x, nodes[N].y]); break; } pts.push([L[1].x, L[1].y]); k = L[0] >> 1; s = L[0] & 1; } return pts; };
  live.forEach((e, k) => { for (const s of [0, 1]) if (!seen.has(k) && !link.has(key(k, s))){ const N = s ? e.b : e.a, head = N != null ? [[nodes[N].x, nodes[N].y]] : []; out.push(head.concat(run(k, s))); } });
  live.forEach((e, k) => { if (!seen.has(k)) out.push(run(k, 0)); });
  // a part that is one blob of crossings only
  nodes.forEach((N, i) => { if (to[i] === i && !N.e.length) out.push([[N.x, N.y]]); });
  return out;
};
const smooth = p => { if (p.length < 5) return p; let q = p; for (let k = 0; k < 2; k++) q = q.map((z, i) => i && i < q.length - 1 ? [(q[i - 1][0] + 2 * z[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * z[1] + q[i + 1][1]) / 4] : z); return q.filter((z, i) => i % 2 === 0 || i === q.length - 1); };

P.trace = img => {
  const M = P.mask(img), {m, w, h} = M; const ruled = unrule(M);
  // close one-pixel gaps left by the ruling or a dry pen
  if (ruled){ const c = Uint8Array.from(m); for (let y = 2; y < h - 2; y++) for (let x = 0; x < w; x++){ const i = y * w + x; if (!m[i] && (m[i - w] && (m[i + w] || m[i + 2 * w]) || m[i - 2 * w] && m[i + w])) c[i] = 1; } m.set(c); }
  let parts = P.parts(m, w, h); const area = parts.reduce((s, q) => s + q.px.length, 0); if (!area) return {strokes: [], pen: 0, dark: M.dark, ruled: !!ruled};
  // pen width: twice the area over the outline
  let per = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++){ const i = y * w + x; if (m[i] && !(m[i - 1] && m[i + 1] && m[i - w] && m[i + w])) per++; } const pen = Math.max(1, 2 * area / Math.max(1, per));
  // dirt: specks smaller than a dot of this pen; the dark edge of the table around the sheet
  parts = parts.filter(q => { const bw = q.x1 - q.x0 + 1, bh = q.y1 - q.y0 + 1, edge = q.x0 < 2 || q.y0 < 2 || q.x1 > w - 3 || q.y1 > h - 3; return q.px.length >= Math.max(4, 0.55 * pen * pen) && !(edge && (bw > 0.3 * w || bh > 0.3 * h || q.px.length > 40 * pen * pen)) && !(q.px.length > 0.5 * bw * bh && Math.min(bw, bh) > 6 * pen); });
  const strokes = [];
  parts.forEach((q, gi) => { const bw = q.x1 - q.x0 + 1, bh = q.y1 - q.y0 + 1, W = bw + 2, H = bh + 2;
    if (Math.max(bw, bh) <= 2.6 * pen){ const cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, r = Math.max(0, (Math.max(bw, bh) - pen) / 2); strokes.push({t: 'pen', w: 2, p: r < 1 ? [[cx, cy, 0.5]] : bw >= bh ? [[cx - r, cy, 0.5], [cx + r, cy, 0.5]] : [[cx, cy - r, 0.5], [cx, cy + r, 0.5]]}); return; }
    const s = new Uint8Array(W * H); for (const i of q.px){ const x = i % w, y = (i - x) / w; s[(y - q.y0 + 1) * W + x - q.x0 + 1] = 1; }
    for (const line of P.follow(P.thin(s, W, H), W, H, pen)){ let p = smooth(line).map(([x, y]) => [x + q.x0 - 1, y + q.y0 - 1, 0.5]); if (!p.length) continue;
      const a = p[0], b = p[p.length - 1], bx = p.reduce((s, z) => [Math.min(s[0], z[0]), Math.max(s[1], z[0]), Math.min(s[2], z[1]), Math.max(s[3], z[1])], [1e9, -1e9, 1e9, -1e9]); // the pen goes left to right, then down
      if (Math.abs(b[0] - a[0]) > 0.35 * (bx[3] - bx[2]) ? b[0] < a[0] : b[1] < a[1]) p.reverse(); strokes.push({t: 'pen', w: 2, p, g: gi + 1}); } }); // g: the ink these lines were joined in
  return {strokes, pen, dark: M.dark, ruled: !!ruled};
};
if (NODE) module.exports = P; else root.EC.inkphoto = P;
})(typeof window !== 'undefined' ? window : globalThis);
