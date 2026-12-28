/* Eigenvalues of a real matrix as [re, im] pairs (used by linear algebra above 8 × 8 and by the transient tab). */
(function(root){
'use strict';
const cx = {add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]], mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], sc: (a, k) => [a[0] * k, a[1] * k], conj: a => [a[0], -a[1]], abs: a => Math.hypot(a[0], a[1])}, I0 = [0, 0], I1 = [1, 0];
// shifted QR in complex arithmetic; null when it does not settle
function eigs(A0){
  let n = A0.length; const A = A0.map(r => r.map(x => [x, 0])), out = [], nrm = Math.max(1e-300, ...A0.flat().map(Math.abs));
  for (let it = 0; n > 0 && it < 4000; it++){
    if (n === 1){ out.push(A[0][0]); break; }
    let off = 0; for (let j = 0; j < n - 1; j++) off += cx.abs(A[n - 1][j]); if (off < 1e-15 * nrm){ out.push(A[n - 1][n - 1]); n--; continue; }
    // Wilkinson's shift, now and then an odd one to break a cycle
    const a = A[n - 2][n - 2], b = A[n - 2][n - 1], c = A[n - 1][n - 2], d = A[n - 1][n - 1], h = cx.sc(cx.sub(a, d), .5), q = cx.add(cx.mul(h, h), cx.mul(b, c)), m = Math.sqrt(cx.abs(q)), g = Math.atan2(q[1], q[0]) / 2, r = [m * Math.cos(g), m * Math.sin(g)], e1 = cx.add(cx.add(d, h), r), e2 = cx.sub(cx.add(d, h), r); let mu = cx.abs(cx.sub(e1, d)) < cx.abs(cx.sub(e2, d)) ? e1 : e2; if (it % 17 === 16) mu = cx.add(mu, [off * .7, off * .3]);
    for (let i = 0; i < n; i++) A[i][i] = cx.sub(A[i][i], mu);
    // QR by Gram–Schmidt (twice, for accuracy), then R·Q
    const Q = [], R = Array.from({length: n}, () => new Array(n).fill(I0)); for (let j = 0; j < n; j++){ let w = A.slice(0, n).map(row => row[j]); for (let pass = 0; pass < 2; pass++) for (let k = 0; k < j; k++){ let z = I0; for (let i = 0; i < n; i++) z = cx.add(z, cx.mul(cx.conj(Q[k][i]), w[i])); R[k][j] = cx.add(R[k][j], z); w = w.map((x, i) => cx.sub(x, cx.mul(z, Q[k][i]))); } let l = Math.hypot(...w.map(cx.abs)); if (l < 1e-17 * nrm){ // a zero column: any unit vector orthogonal to the others
          l = 0; for (let t = 0; t < n; t++){ let u = Array.from({length: n}, (_, i) => i === t ? I1 : I0); for (let pass = 0; pass < 2; pass++) for (const q0 of Q){ let z = I0; for (let i = 0; i < n; i++) z = cx.add(z, cx.mul(cx.conj(q0[i]), u[i])); u = u.map((x, i) => cx.sub(x, cx.mul(z, q0[i]))); } const L = Math.hypot(...u.map(cx.abs)); if (L > .1){ w = u.map(x => cx.sc(x, 1 / L)); break; } } } else w = w.map(x => cx.sc(x, 1 / l)); R[j][j] = [l, 0]; Q.push(w); }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++){ let z = I0; for (let k = i; k < n; k++) z = cx.add(z, cx.mul(R[i][k], Q[j][k])); A[i][j] = z; }
    for (let i = 0; i < n; i++) A[i][i] = cx.add(A[i][i], mu);
  }
  return out.length === A0.length ? out : null;
}
if (typeof module !== 'undefined' && module.exports) module.exports = eigs; else root.EC.eigs = eigs;
})(typeof window !== 'undefined' ? window : globalThis);
