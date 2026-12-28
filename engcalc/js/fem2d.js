/* A small finite-element program: plane stress, 8-node elements, for a plate with a central hole or two round side notches
   pulled along x. One quarter is modelled. No DOM. */
(function(root){
'use strict';
const G3 = [[-Math.sqrt(.6), 5 / 9], [0, 8 / 9], [Math.sqrt(.6), 5 / 9]], XI = [-1, 0, 1, 1, 1, 0, -1, -1], ET = [-1, -1, -1, 0, 1, 1, 1, 0];
// shape functions of the 8-node element and their slopes at (a, b)
const shp = (a, b) => { const N = [], A = [], B = []; for (let i = 0; i < 8; i++){ const x = XI[i], y = ET[i]; if (x && y){ N.push((1 + a * x) * (1 + b * y) * (a * x + b * y - 1) / 4); A.push(x * (1 + b * y) * (2 * a * x + b * y) / 4); B.push(y * (1 + a * x) * (a * x + 2 * b * y) / 4); } else if (!x){ N.push((1 - a * a) * (1 + b * y) / 2); A.push(-a * (1 + b * y)); B.push(y * (1 - a * a) / 2); } else { N.push((1 + a * x) * (1 - b * b) / 2); A.push(x * (1 - b * b) / 2); B.push(-b * (1 + a * x)); } } return [N, A, B]; };
function plate({kind = 'hole', W, d, L, t = 1, E = 200000, nu = .3, S = 1, n = 8}){
  const r = d / 2, Y = W / 2, X = Math.max((L || 3 * W) / 2, Y * 1.0001), nodes = [], els = [], map = new Map();
  const node = (x, y) => { const k = Math.round(x / W * 1e7) + ',' + Math.round(y / W * 1e7); if (!map.has(k)){ map.set(k, nodes.length); nodes.push([x, y]); } return map.get(k); };
  const block = (F, nu_, nv) => { for (let i = 0; i < nu_; i++) for (let j = 0; j < nv; j++){ const at = (a, b) => F((i + (a + 1) / 2) / nu_, (j + (b + 1) / 2) / nv); els.push(XI.map((x, k) => node(...at(x, ET[k])))); } };
  // the square round the hole: s from the hole to the edge (finer at the hole), q round the hole
  const nr = n + 4, g = Math.max(1.6, (Y / r) ** 1.4), grade = s => (g ** s - 1) / (g - 1), mix = (q0, side) => (s, q) => { const th = Math.PI / 4 * (side ? 1 + q : q), a = side ? [Y * (1 - q), Y] : [Y, Y * q], z = grade(s); return [r * Math.cos(th) * (1 - z) + a[0] * z, r * Math.sin(th) * (1 - z) + a[1] * z]; };
  block(mix(0, 0), nr, n); block(mix(0, 1), nr, n); const nx = Math.max(2, Math.ceil((X - Y) / Y * 4)); if (X > Y * 1.01) block((s, q) => [Y + (X - Y) * s, Y * q], nx, n);
  // number the nodes along x so that the matrix stays narrow
  const ord = nodes.map((_, i) => i).sort((i, j) => (nodes[i][0] + nodes[i][1] * .01) - (nodes[j][0] + nodes[j][1] * .01)), pos = []; ord.forEach((q, i) => { pos[q] = i; });
  const N = nodes.length * 2, first = new Int32Array(N).fill(N), dof = els.map(e => e.flatMap(q => [2 * pos[q], 2 * pos[q] + 1])); dof.forEach(D => { const m = Math.min(...D); D.forEach(i => { first[i] = Math.min(first[i], m); }); });
  const K = Array.from(first, (f0, i) => new Float64Array(i - f0 + 1)), F = new Float64Array(N), c = E / (1 - nu * nu), D3 = c * (1 - nu) / 2;
  const jac = (e, A, B) => { let a = 0, b = 0, p = 0, q = 0; e.forEach((k, i) => { const [x, y] = nodes[k]; a += A[i] * x; b += A[i] * y; p += B[i] * x; q += B[i] * y; }); const J = a * q - b * p; return [J, A.map((z, i) => (q * z - b * B[i]) / J), A.map((z, i) => (a * B[i] - p * z) / J)]; };
  els.forEach((e, m) => { const D = dof[m], k = Array.from({length: 16}, () => new Float64Array(16)); for (const [a, wa] of G3) for (const [b, wb] of G3){ const [, A, B] = shp(a, b), [J, X_, Y_] = jac(e, A, B), w = Math.abs(J) * wa * wb * t; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++){ k[2 * i][2 * j] += w * (c * X_[i] * X_[j] + D3 * Y_[i] * Y_[j]); k[2 * i][2 * j + 1] += w * (c * nu * X_[i] * Y_[j] + D3 * Y_[i] * X_[j]); k[2 * i + 1][2 * j] += w * (c * nu * Y_[i] * X_[j] + D3 * X_[i] * Y_[j]); k[2 * i + 1][2 * j + 1] += w * (c * Y_[i] * Y_[j] + D3 * X_[i] * X_[j]); } }
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) if (D[j] <= D[i]) K[D[i]][D[j] - first[D[i]]] += k[i][j]; });
  // the pull S on the far edge, shared 1 : 4 : 1 over each element side; symmetry on the cut faces
  const eps = W * 1e-6, far = X > Y * 1.01 ? X : Y; els.forEach(e => { const s = [[2, 3, 4], [4, 5, 6], [6, 7, 0], [0, 1, 2]].find(q => q.every(i => Math.abs(nodes[e[i]][0] - far) < eps)); if (s){ const h = Math.abs(nodes[e[s[0]]][1] - nodes[e[s[2]]][1]) * S * t; [1 / 6, 2 / 3, 1 / 6].forEach((q, i) => { F[2 * pos[e[s[i]]]] += q * h; }); } });
  nodes.forEach(([x, y], i) => { const fix = q => { K[q][q - first[q]] += 1e9 * E * t; }; if (x < eps) fix(2 * pos[i]); if (kind === 'hole' ? y < eps : y > Y - eps) fix(2 * pos[i] + 1); });
  // Cholesky on the profile
  for (let i = 0; i < N; i++){ const Ki = K[i], fi = first[i]; for (let j = fi; j <= i; j++){ const Kj = K[j], fj = first[j]; let s = Ki[j - fi]; for (let k = Math.max(fi, fj); k < j; k++) s -= Ki[k - fi] * Kj[k - fj]; if (j < i) Ki[j - fi] = s / Kj[j - fj]; else { if (!(s > 0)) throw new Error('The mesh is not usable for these sizes.'); Ki[j - fi] = Math.sqrt(s); } } }
  for (let i = 0; i < N; i++){ let s = F[i]; for (let k = first[i]; k < i; k++) s -= K[i][k - first[i]] * F[k]; F[i] = s / K[i][i - first[i]]; } for (let i = N - 1; i >= 0; i--){ F[i] /= K[i][i - first[i]]; for (let k = first[i]; k < i; k++) F[k] -= K[i][k - first[i]] * F[i]; }
  // stresses: at the 2 × 2 Gauss points (the accurate ones), carried to the nodes, averaged between elements
  const sum = nodes.map(() => [0, 0, 0, 0]), q3 = 1 / Math.sqrt(3); els.forEach((e, m) => { const D = dof[m], at = [[-q3, -q3], [q3, -q3], [q3, q3], [-q3, q3]].map(([a, b]) => { const [, A, B] = shp(a, b), [, X_, Y_] = jac(e, A, B); let ex = 0, ey = 0, g_ = 0; for (let i = 0; i < 8; i++){ const u = F[D[2 * i]], v = F[D[2 * i + 1]]; ex += X_[i] * u; ey += Y_[i] * v; g_ += Y_[i] * u + X_[i] * v; } return [c * (ex + nu * ey), c * (ey + nu * ex), D3 * g_]; });
    e.forEach((k, i) => { const a = XI[i] / q3, b = ET[i] / q3, w = [(1 - a) * (1 - b) / 4, (1 + a) * (1 - b) / 4, (1 + a) * (1 + b) / 4, (1 - a) * (1 + b) / 4]; for (let z = 0; z < 3; z++) sum[k][z] += at.reduce((s, q, h) => s + w[h] * q[z], 0); sum[k][3]++; }); });
  const sig = sum.map(s => { const [x, y, z] = s.slice(0, 3).map(q => q / s[3]); return {x, y, z, vm: Math.sqrt(x * x - x * y + y * y + 3 * z * z)}; }), top = map.get('0,' + Math.round(r / W * 1e7)), endU = Math.max(...nodes.map((_, i) => F[2 * pos[i]]));
  return {nodes, els, sig, u: nodes.map((_, i) => [F[2 * pos[i]], F[2 * pos[i] + 1]]), peak: sig[top].x, vm: Math.max(...sig.map(q => q.vm)), elong: 2 * endU, r, X: far, Y, kind};
}
if (typeof module !== 'undefined' && module.exports) module.exports = {plate}; else root.EC.fem2d = {plate};
})(typeof window !== 'undefined' ? window : globalThis);
