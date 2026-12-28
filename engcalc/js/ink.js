/* Ink recognition for Notes: reads handwritten truth tables and equations from pen strokes.
   - classify(): a small CNN (weights in hwnet.js, trained on MNIST, EMNIST and HASYv2) for digits, letters, Greek,
     + ( ) / √ ∫ Σ ∞ (o is read as 0, l as 1 and × as x: the neighbours decide afterwards, see settle())
   - geometric rules for − = . · ÷ and superscripts (exponents)
   - layout: fraction bars, roots, integrals and sums with limits are read from the inside out
   - analyze(strokes): finds blocks on the page and says what each one is (truth table, equation, function, expression)
   Pure functions: runs in the browser (EC.ink) and in Node (tests). A stroke is {p: [[x, y, pressure], ...]}. */
(function(root){
'use strict';
const I = {};

/* ---------------- CNN ---------------- */
let NET = null;
function loadNet(){
  if (NET) return NET;
  const src = root.EC_HWNET || (typeof globalThis !== 'undefined' && globalThis.EC_HWNET);
  if (!src) return null;
  const dec = typeof atob === 'function' ? s => Uint8Array.from(atob(s), c => c.charCodeAt(0)) : s => Uint8Array.from(Buffer.from(s, 'base64'));
  const L = {};
  src.layers.forEach(l => { const b = dec(l.d), a = new Float32Array(b.length); for (let i = 0; i < b.length; i++) a[i] = ((b[i] << 24) >> 24) * l.s; L[l.n] = {a, shape: l.shape}; });
  NET = {L, classes: src.classes};
  return NET;
}
function conv(x, C, H, W, w, b, O){ // 3x3, padding 1, then ReLU
  const y = new Float32Array(O * H * W);
  for (let o = 0; o < O; o++){
    const bo = b[o];
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++){
      let s = bo;
      for (let c = 0; c < C; c++){
        const wb = ((o * C + c) * 9), xb = c * H * W;
        for (let di = -1; di <= 1; di++){ const ii = i + di; if (ii < 0 || ii >= H) continue;
          for (let dj = -1; dj <= 1; dj++){ const jj = j + dj; if (jj < 0 || jj >= W) continue; s += x[xb + ii * W + jj] * w[wb + (di + 1) * 3 + dj + 1]; } }
      }
      y[(o * H + i) * W + j] = s > 0 ? s : 0;
    }
  }
  return y;
}
function pool(x, C, H, W){ const h = H >> 1, w = W >> 1, y = new Float32Array(C * h * w);
  for (let c = 0; c < C; c++) for (let i = 0; i < h; i++) for (let j = 0; j < w; j++){ const b = c * H * W; y[(c * h + i) * w + j] = Math.max(x[b + 2 * i * W + 2 * j], x[b + 2 * i * W + 2 * j + 1], x[b + (2 * i + 1) * W + 2 * j], x[b + (2 * i + 1) * W + 2 * j + 1]); }
  return y; }
function fc(x, w, b, O, relu){ const N = x.length, y = new Float32Array(O); for (let o = 0; o < O; o++){ let s = b[o]; for (let i = 0; i < N; i++) s += x[i] * w[o * N + i]; y[o] = relu && s < 0 ? 0 : s; } return y; }
I.logits = img => {
  const n = loadNet(); if (!n) return null; const L = n.L;
  const O = k => L[k + '.weight'].shape[0]; let x = img, C = 1, N = 28;
  for (const k of ['c1', 'c2', 'c3']){ x = pool(conv(x, C, N, N, L[k + '.weight'].a, L[k + '.bias'].a, O(k)), O(k), N, N); C = O(k); N >>= 1; }
  x = fc(x, L['f1.weight'].a, L['f1.bias'].a, O('f1'), true);
  return fc(x, L['f2.weight'].a, L['f2.bias'].a, n.classes.length, false);
};
I.classes = () => (loadNet() || {classes: []}).classes;
const softmax = z => { const m = Math.max(...z), e = Array.from(z, v => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); };

/* ---------------- geometry ---------------- */
const bboxOf = ss => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; ss.forEach(s => s.p.forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; })); return {x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2}; };
I.bbox = bboxOf;
const len = s => { let L = 0; for (let i = 1; i < s.p.length; i++) L += Math.hypot(s.p[i][0] - s.p[i - 1][0], s.p[i][1] - s.p[i - 1][1]); return L; };
const median = a => { if (!a.length) return 0; const b = [...a].sort((p, q) => p - q), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

// rasterise a symbol (MNIST style: 20x20 box centred in 28x28, white ink on black)
I.raster = ss => {
  const b = bboxOf(ss), side = Math.max(b.w, b.h, 1), s = 20 / side, ox = 14 - b.cx * s, oy = 14 - b.cy * s;
  const segs = []; ss.forEach(st => { const P = st.p.map(([x, y]) => [x * s + ox, y * s + oy]); if (P.length === 1) segs.push([P[0], P[0]]); for (let i = 1; i < P.length; i++) segs.push([P[i - 1], P[i]]); });
  const img = new Float32Array(784), R = 1.25; // half line width in pixels
  for (let i = 0; i < 28; i++) for (let j = 0; j < 28; j++){
    const px = j + 0.5, py = i + 0.5; let d = Infinity;
    for (const [a, c] of segs){ const dx = c[0] - a[0], dy = c[1] - a[1], L = dx * dx + dy * dy; let t = L ? ((px - a[0]) * dx + (py - a[1]) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = a[0] + t * dx - px, ey = a[1] + t * dy - py, dd = ex * ex + ey * ey; if (dd < d) d = dd; }
    d = Math.sqrt(d); img[i * 28 + j] = d <= R - 0.5 ? 1 : d >= R + 0.5 ? 0 : R + 0.5 - d;
  }
  return img;
};
// classify a symbol: returns [{c, p}] sorted; allow restricts the classes
const GREEK = 'πθαβγδελμρστφψωΩΔ';
// letters are rarer than digits in what is written here: how much a class counts
const PRIOR = c => /[\dxy+()/]/.test(c) ? 1 : /[abcdefntz]/.test(c) ? .5 : /[kmrvsgi]/.test(c) ? .3 : /[δεγτψρσ]/.test(c) ? .15 : GREEK.includes(c) ? .5 : c === '√' || c === 'Σ' || c === '∫' ? .15 : /[∂±]/.test(c) ? .06 : /[≤≥≠<>]/.test(c) ? .2 : .7;
const REL = '≤≥≠<>';
I.classify = (ss, allow) => {
  const z = I.logits(I.raster(ss)); if (!z) return [{c: '?', p: 0}];
  const cl = I.classes(); let pr = softmax(z).map((p, i) => ({c: cl[i], p: allow ? p : p * PRIOR(cl[i])})); if (!allow){ const s = pr.reduce((a, q) => a + q.p, 0); pr.forEach(q => { q.p /= s; }); }
  if (allow){ pr = pr.filter(q => allow.includes(q.c)); const s = pr.reduce((a, q) => a + q.p, 0) || 1; pr.forEach(q => { q.raw = q.p; q.p /= s; }); }
  return pr.sort((a, b) => b.p - a.p);
};

/* ---------------- segmentation ---------------- */
// group strokes into symbols: strokes whose x-extents overlap a lot belong together (+, =, x, 4, 5, f ...)
I.symbols = (strokes, vmax = 0.6) => {
  const items = strokes.map(s => ({ss: [s], b: bboxOf([s])})).sort((a, b) => a.b.x0 - b.b.x0);
  const H = median(items.map(q => Math.max(q.b.h, q.b.w * 0.6))) || 20, HB = Math.max(H, ...items.map(q => q.b.h).sort((a, b) => a - b).slice(Math.floor(items.length * 0.85), Math.floor(items.length * 0.85) + 1));
  // the two lines of =, whatever the size of the rest
  const lineish = q => q.ss.length === 1 && q.b.w > 2.2 * q.b.h && q.b.w > 0.15 * H && len(q.ss[0]) < 1.3 * q.b.w;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++){ const p = items[i], q = items[j], a = p.b, b = q.b, W = Math.max(a.w, b.w), g = Math.abs(a.cy - b.cy); if (!lineish(p) || !lineish(q) || Math.min(a.w, b.w) < 0.5 * W || Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) < 0.6 * Math.min(a.w, b.w) || g > 1.25 * W || g > 1.2 * HB) continue;
    if (items.some(t => t !== p && t !== q && t.b.cx > Math.min(a.x0, b.x0) && t.b.cx < Math.max(a.x1, b.x1) && t.b.cy > Math.min(a.cy, b.cy) && t.b.cy < Math.max(a.cy, b.cy) || t.b.h > 1.5 * t.b.w && t.b.h > 0.4 * W && Math.abs(t.b.cx - (a.x0 + a.x1) / 2) < 0.3 * W && t !== p && t !== q && t.b.y0 < Math.min(a.cy, b.cy) - 0.15 * W && t.b.y1 > Math.min(a.cy, b.cy) + 0.1 * W && t.b.y1 < Math.max(a.cy, b.cy) + 0.1 * W)) continue; const ss = p.ss.concat(q.ss); items[i] = {ss, b: bboxOf(ss), eq: true}; items.splice(j, 1); break; }
  const crosses = (a, b) => a.w > 2 * a.h && a.w < 1.1 * HB && a.x0 < b.cx && a.x1 > b.cx && a.cy > b.y0 + 0.15 * b.h && a.cy < b.y1 - 0.2 * b.h && b.h > b.w; // the bar of f and t
  // from a photo: lines that were joined ink belong to one symbol
  for (let i = 0; i < items.length; i++) for (let j = items.length - 1; j > i; j--){ const p = items[i], q = items[j], g = p.ss[0].g; if (!g || q.ss[0].g !== g || p.eq || q.eq) continue; const ss = p.ss.concat(q.ss), b = bboxOf(ss); if (b.w < 1.3 * HB){ items[i] = {ss, b}; items.splice(j, 1); } }
  // a slanted line beside a letter without touching it is a division sign, not part of the letter
  const slash = q => { if (q.ss.length > 1 || q.b.h < 0.6 * HB || q.b.w < 0.15 * q.b.h || q.b.w > 0.95 * q.b.h || !straight(q.ss[0])) return false; const p = q.ss[0].p, a = p[0], z = p[p.length - 1]; return (a[0] - z[0]) * (a[1] - z[1]) < 0; };
  const apart = (p, q) => { let m = 1e9; for (const s of p.ss) for (const a of s.p) for (const t of q.ss) for (let i = 0; i < t.p.length; i++){ const b = t.p[i], c = t.p[i + 1] || b, dx = c[0] - b[0], dy = c[1] - b[1], L = dx * dx + dy * dy, k = L ? Math.max(0, Math.min(1, ((a[0] - b[0]) * dx + (a[1] - b[1]) * dy) / L)) : 0; m = Math.min(m, Math.hypot(b[0] + k * dx - a[0], b[1] + k * dy - a[1])); } return m > 0.1 * HB; };
  let merged = true;
  while (merged){
    merged = false;
    outer: for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++){
      if (items[i].eq || items[j].eq) continue; const a = items[i].b, b = items[j].b;
      const ov = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + 3, narrow = Math.max(4, Math.min(a.w, b.w));
      const vgap = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
      const tiny = q => q.w < 0.25 * H && q.h < 0.25 * H;
      if (tiny(a) || tiny(b)) { if (!(ov > 0 && vgap < 0.15 * H && !(tiny(a) && tiny(b)))) continue; }
      if (ov > 0.3 * narrow && vgap < vmax * H && (Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0) < 1.3 * HB || crosses(a, b) || crosses(b, a)) && !((slash(items[i]) || slash(items[j])) && Math.min(a.h, b.h) > 0.3 * HB && apart(items[i], items[j]))){
        items[i] = {ss: items[i].ss.concat(items[j].ss), b: bboxOf(items[i].ss.concat(items[j].ss))}; items.splice(j, 1); merged = true; break outer;
      }
    }
  }
  return items.sort((a, b) => a.b.x0 - b.b.x0);
};
// a stroke that is a table rule: long and straight compared with the writing size
const straight = s => { const b = bboxOf([s]), d = Math.hypot(b.w, b.h); return d > 0 && len(s) < 1.15 * d; };
I.rules = (strokes, H) => strokes.filter(s => { const b = bboxOf([s]); return straight(s) && Math.max(b.w, b.h) > 2.6 * H && Math.min(b.w, b.h) < 0.35 * Math.max(b.w, b.h); });

// < or >: one stroke of two straight arms that meet at mid height on one side
function angle(s, b){
  const p = s.p, n = p.length; if (n < 3 || b.w < 0.5 * b.h || b.w > 2.6 * b.h) return null; const a = p[0], z = p[n - 1]; if ((a[1] - b.cy) * (z[1] - b.cy) > 0 || Math.abs(a[1] - z[1]) < 0.7 * b.h) return null;
  for (const [c, sg] of [['<', 1], ['>', -1]]){ let k = 0; p.forEach((q, i) => { if ((q[0] - p[k][0]) * sg < 0) k = i; }); const v = p[k], far = q => (q[0] - v[0]) * sg > 0.7 * b.w; if (k < 1 || k > n - 2 || !far(a) || !far(z) || Math.abs(v[1] - b.cy) > 0.22 * b.h) continue; const st = L => len({p: L}) < 1.05 * Math.hypot(L[0][0] - L[L.length - 1][0], L[0][1] - L[L.length - 1][1]); if (st(p.slice(0, k + 1)) && st(p.slice(k))) return c; }
  return null;
}
// geometric symbols that the CNN does not know
function geom(sym, H){
  if (sym.eq) return '=';
  const b = sym.b, ss = sym.ss;
  const flat = q => q.w > 1.8 * q.h && q.w > 0.2 * H;
  if (ss.length === 1 && b.w < 0.22 * H && b.h < 0.22 * H) return b.w > 0.12 * H && b.w > 2.5 * b.h ? '-' : '.';
  if (ss.length === 1 && flat(b) && straight(ss[0])) return '-';
  if (ss.length === 1){ const r = angle(ss[0], b); if (r && b.h > 0.3 * H && b.h < 1.25 * H) return r; }
  if (ss.length === 2){ const a = bboxOf([ss[0]]), c = bboxOf([ss[1]]); if (flat(a) && flat(c) && Math.abs(a.cy - c.cy) > 0.12 * H && Math.abs(a.cy - c.cy) < 0.9 * H) return '='; }
  return null;
}

/* ---------------- lines and blocks ---------------- */
// cluster strokes into blocks: strokes closer than ~1.6 × writing height belong to the same block
I.blocks = strokes => {
  if (!strokes.length) return [];
  const bs = strokes.map(s => bboxOf([s])), H = median(bs.map(b => Math.max(b.h, b.w * 0.5)).filter(h => h > 3)) || 24;
  const par = strokes.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const gap = (a, b) => Math.hypot(Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1)), Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1)));
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (gap(bs[i], bs[j]) < (Math.min(bs[i].y1, bs[j].y1) - Math.max(bs[i].y0, bs[j].y0) > 0.5 * Math.min(bs[i].h, bs[j].h) ? 2 : 1.6) * H) par[find(i)] = find(j);
  const groups = new Map(); strokes.forEach((s, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(s); });
  return [...groups.values()].map(ss => ({ss, b: bboxOf(ss), H}));
};
// rows of symbols by vertical position
function rowsOf(syms, H){
  const s = [...syms].sort((a, b) => a.b.cy - b.b.cy), rows = [];
  s.forEach(q => { const r = rows[rows.length - 1]; if (r && q.b.cy - r.cy < 0.6 * H) { r.items.push(q); r.cy = r.items.reduce((a, t) => a + t.b.cy, 0) / r.items.length; } else rows.push({cy: q.b.cy, items: [q]}); });
  rows.forEach(r => r.items.sort((a, b) => a.b.cx - b.b.cx));
  return rows;
}

/* ---------------- truth tables ---------------- */
function readTable(blk){
  const H0 = blk.H, rules = I.rules(blk.ss, H0), ink = blk.ss.filter(s => !rules.includes(s));
  const syms = I.symbols(ink, 0); if (syms.length < 6) return null;
  const H = median(syms.map(q => Math.max(q.b.h, 4)));
  const rows = rowsOf(syms, H); if (rows.length < 3) return null;
  // columns: cluster x centres of all symbols
  const xs = syms.map(q => q.b.cx).sort((a, b) => a - b), cols = [];
  xs.forEach(x => { const c = cols[cols.length - 1]; if (c && x - c.max < 0.9 * H) { c.max = x; c.n++; c.sum += x; } else cols.push({min: x, max: x, n: 1, sum: x}); });
  cols.forEach(c => c.x = c.sum / c.n);
  const nc = cols.length; if (nc < 2 || nc > 9) return null;
  const colOf = x => { let k = 0; cols.forEach((c, i) => { if (Math.abs(c.x - x) < Math.abs(cols[k].x - x)) k = i; }); return k; };
  let header = null, body = rows, low = 0;
  const cell = r => { const v = new Array(nc).fill(null); r.items.forEach(q => { const k = colOf(q.b.cx); if (v[k]) v[k].ss = v[k].ss.concat(q.ss); else v[k] = {ss: q.ss.slice(), b: q.b}; }); return v; };
  const read = (cells, allowX) => cells.map(q => { if (!q) return null; const c = I.classify(q.ss, allowX ? ['0', '1', 'x'] : ['0', '1']); return {v: c[0].c, p: c[0].p, raw: c[0].raw}; });
  // header row: symbols that do not look like 0/1 at all
  const first = read(cell(rows[0]), false);
  if (first.filter(Boolean).reduce((a, q) => a + q.raw, 0) / Math.max(1, first.filter(Boolean).length) < 0.35){ header = rows[0]; body = rows.slice(1); }
  if (body.length < 2) return null;
  const grid = body.map(r => read(cell(r), true));
  let bad = 0; grid.forEach(r => r.forEach(q => { if (!q) bad++; else if (q.raw < 0.25) low++; }));
  if (bad > 0 || low > 0.25 * grid.length * nc) return null;
  // inputs: the first n columns, n such that 2^n rows (else n = columns − 1 with missing rows as don't care)
  let n = nc - 1;
  for (let k = 1; k < nc; k++) if (1 << (nc - k) === grid.length){ n = nc - k; break; }
  if (n < 1 || n > 4) return null;
  const nOut = nc - n, seen = new Set(), outs = Array.from({length: nOut}, () => ({ones: [], dcs: []}));
  for (const r of grid){
    if (r.slice(0, n).some(q => q.v === 'x')) return null;
    const m = r.slice(0, n).reduce((a, q) => a * 2 + (q.v === '1' ? 1 : 0), 0);
    if (seen.has(m)) return null; seen.add(m);
    for (let k = 0; k < nOut; k++){ const q = r[n + k]; if (q.v === '1') outs[k].ones.push(m); else if (q.v === 'x') outs[k].dcs.push(m); }
  }
  const missing = []; for (let m = 0; m < (1 << n); m++) if (!seen.has(m)){ missing.push(m); outs.forEach(o => o.dcs.push(m)); }
  const names = 'ABCD'.slice(0, n).split(''), onames = nOut === 1 ? ['F'] : Array.from({length: nOut}, (_, i) => 'F' + (i + 1));
  const conf = grid.flat().reduce((a, q) => Math.min(a, q.p), 1);
  return {kind: 'table', n, nOut, names, onames, outs, rows: grid.map(r => r.map(q => q.v)), missing, header: !!header, conf};
}

/* ---------------- fractions, roots, sums, integrals ---------------- */
const flat = (b, H) => b.w > 1.8 * b.h && b.w > 0.2 * H;
const near = (a, b) => Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1));
// a root sign in one stroke: a dip on the left, up to the top, then a long line to the right
function isRoot(s, b, H){
  const p = s.p; if (p.length < 5 || b.w < 0.7 * H || b.h < 0.5 * H) return false;
  let k = 0; const n = p.length; p.forEach((q, i) => { if (q[1] > p[k][1]) k = i; }); if (k < 1 || k > 0.75 * n || p[k][0] > b.x0 + 0.5 * b.w) return false;
  let t = k; while (t < n - 1 && p[t][1] > b.y0 + 0.22 * b.h) t++; const e = p[n - 1], top = p.slice(t), bt = bboxOf([{p: top}]);
  return e[0] > b.x1 - 0.08 * b.w && bt.w > 0.4 * b.w && bt.h < 0.4 * b.h && len({p: top}) < 1.3 * bt.w + 0.1 * H && p.slice(k, t + 1).every((q, i, a) => !i || q[1] <= a[i - 1][1] + 0.08 * b.h);
}
const one = t => /^(?:\d+(?:\.\d+)?|[a-zπθαβγδελμρστφψωΩΔ∞])$/.test(t), group = t => one(t) ? t : `(${t})`;
// strokes → items; an item is {ss, b} or, once read, {ss, b, atom: text, k: kind}
function layout(strokes, H){
  let items = strokes.map(s => ({ss: [s], b: bboxOf([s])})), found = false;
  const single = q => !q.atom && q.ss.length === 1, take = (q, inside, text, k, extra) => { items = items.filter(t => t !== q && !inside.includes(t)); const ss = q.ss.concat(...inside.map(t => t.ss)); items.push(Object.assign({ss, b: bboxOf(ss), atom: text, k, conf: extra && extra.conf}, extra)); };
  // ÷ and the dot of an i
  for (const q of items.slice()){
    if (!items.includes(q) || !single(q)) continue; const b = q.b, dot = t => single(t) && t.b.w < 0.25 * H && t.b.h < 0.25 * H;
    if (flat(b, H) && straight(q.ss[0]) && b.w < 1.6 * H){ const u = items.find(t => dot(t) && t.b.cx > b.x0 && t.b.cx < b.x1 && t.b.cy < b.cy && b.y0 - t.b.y1 < 0.5 * H), d = items.find(t => dot(t) && t.b.cx > b.x0 && t.b.cx < b.x1 && t.b.cy > b.cy && t.b.y0 - b.y1 < 0.5 * H); if (u && d) take(q, [u, d], '÷', 'op'); }
    else if (b.h > 0.15 * H && b.w < 0.6 * b.h){ const u = items.find(t => dot(t) && t.b.h < 0.6 * b.h && t.b.cx > b.x0 - 0.2 * H && t.b.cx < b.x1 + 0.2 * H && t.b.y1 <= b.y0 + 2 && b.y0 - t.b.y1 < Math.min(0.75 * H, 0.9 * b.h)); if (u){ items = items.filter(t => t !== u && t !== q); const ss = q.ss.concat(u.ss); items.push({ss, b: bboxOf(ss), sym: true}); } }
  }
  const roots = items.filter(q => single(q) && (isRoot(q.ss[0], q.b, H) || q.b.w > 1.1 * H && q.b.h > 0.6 * H && (r => r.c === '√' && r.p > 0.4)(I.classify(q.ss)[0]))), bars = items.filter(q => single(q) && !roots.includes(q) && flat(q.b, H) && len(q.ss[0]) < 1.3 * q.b.w && q.b.h < 0.35 * q.b.w);
  for (const q of roots.concat(bars).sort((a, b) => a.b.w - b.b.w)){
    if (!items.includes(q)) continue; const b = q.b, rest = items.filter(t => t !== q);
    if (roots.includes(q)){ const inn = rest.filter(t => t.b.cx > b.x0 + 0.12 * b.w && t.b.cx < b.x1 + 0.1 * H && t.b.cy > b.y0 - 0.05 * H && t.b.cy < b.y1 + 0.35 * H); if (!inn.length) continue; const r = seq(inn, H); if (!r) continue; found = true; take(q, inn, `√(${r.text})`, 'root', {conf: r.conf}); continue; }
    const over = t => t.b.cx > b.x0 - 0.15 * H && t.b.cx < b.x1 + 0.15 * H && t.b.w < b.w + 0.7 * H, grow = up => { // what is stacked on one side of the bar
      const wall = bars.filter(z => z !== q && items.includes(z) && z.b.w > 0.7 * b.w && z.b.w > 1.2 * H && z.b.x0 < b.cx && z.b.x1 > b.cx && (up ? z.b.cy < b.cy : z.b.cy > b.cy)).map(z => z.b.cy), beyond = t => wall.some(y => up ? t.b.cy < y : t.b.cy > y);
      const side = rest.filter(t => !beyond(t) && !(wall.length && bars.includes(t) && wall.includes(t.b.cy)) && (over(t) || up && t.b.w < b.w && t.b.cx < b.x1 + 0.7 * H && t.b.cx > b.cx && t.b.y1 < b.y0 - 0.3 * H && t.b.h < 0.75 * H && rest.some(z => z !== t && over(z) && z.b.cy < b.cy && z.b.cy > t.b.cy && t.b.x0 - z.b.x1 < 0.4 * H)) && (up ? t.b.y1 < b.cy + 0.12 * H && t.b.cy < b.cy : t.b.y0 > b.cy - 0.12 * H && t.b.cy > b.cy)); const got = side.filter(t => (up ? b.y0 - t.b.y1 : t.b.y0 - b.y1) < (b.w > 0.7 * H ? 0.8 : 0.6) * H); if (!got.length) return got;
      for (let more = true; more;){ more = false; const g = bboxOf(got.flatMap(t => t.ss)); for (const t of side) if (!got.includes(t) && near(t.b, g) < 0.12 * H && Math.abs(t.b.cy - b.cy) < g.h + 1.2 * H){ got.push(t); more = true; } } return got; };
    const up = grow(true), dn = grow(false); if (!up.length || !dn.length) continue;
    const plain = L => L.every(t => !t.atom && flat(t.b, H)); if (plain(up) || plain(dn)) continue;   // the lines of = and ≡
    const U = seq(up, H), V = seq(dn, H); if (!U || !V) continue; found = true; take(q, up.concat(dn), `${group(U.text)}/${group(V.text)}`, 'frac', {conf: Math.min(U.conf, V.conf), cy: b.cy});
  }
  for (const q of items.slice()){
    if (!items.includes(q) || !single(q) || q.b.h < 1.05 * H) continue; if (items.some(t => t !== q && single(t) && flat(t.b, H) && t.b.x0 < q.b.x1 && t.b.x1 > q.b.x0 && t.b.w < 1.3 * H && t.b.cy > q.b.y0 + 0.2 * q.b.h && t.b.cy < q.b.y1 - 0.25 * q.b.h && t.b.x0 < q.b.cx && t.b.x1 > q.b.cx)) continue; // f and t have a bar across
    const c = I.classify(q.ss)[0], b = q.b, small = t => t !== q && t.b.h < 0.75 * b.h;
    const lim = L => { if (!L.length) return null; const r = seq(L, H * 0.6); return r && r.text; };
    if (c.c === 'Σ' && c.p > 0.3){ const inx = t => small(t) && t.b.cx > b.x0 - 0.7 * H && t.b.cx < b.x1 + 0.5 * H, lo = items.filter(t => inx(t) && t.b.cy > b.y1 - 0.05 * b.h && t.b.y0 - b.y1 < 0.9 * H), hi = items.filter(t => inx(t) && t.b.cy < b.y0 + 0.05 * b.h && b.y0 - t.b.y1 < 0.9 * H), l = lim(lo), h = lim(hi); found = true; take(q, lo.concat(hi), 'Σ' + (l ? `_${group(l)}` : '') + (h ? `^${group(h)}` : ''), 'big', {b0: b}); }
    else if (c.c === '∫' && c.p > 0.2 && b.h > 1.25 * H || b.h > 1.7 * H && I.classify(q.ss).slice(0, 3).some(t => t.c === '∫' && t.p > 0.08)){
      const right = t => small(t) && t.b.x0 > b.x0 - 0.3 * H && t.b.x0 < b.x1 + Math.max(0.6 * H, 0.4 * b.h) && t.b.h < 0.45 * b.h, chain = t0 => { const got = t0; for (let more = true; more;){ more = false; const g = bboxOf(got.flatMap(t => t.ss)); for (const t of items) if (small(t) && !got.includes(t) && t.b.h < 0.45 * b.h && t.b.x0 < g.x1 + 0.3 * H && t.b.x0 > g.x0 && Math.abs(t.b.cy - g.cy) < 0.3 * H){ got.push(t); more = true; } } return got; };
      const hi = chain(items.filter(t => right(t) && t.b.cy < b.y0 + 0.2 * b.h)), lo = chain(items.filter(t => right(t) && t.b.cy > b.y1 - 0.2 * b.h)), l = lim(lo), h = lim(hi); found = true; take(q, l && h ? lo.concat(hi) : [], l && h ? `∫_${group(l)}^${group(h)}` : '∫', 'big', {b0: b}); }
  }
  return {items, found};
}
const symsOf = items => { const raw = items.filter(q => !q.atom && !q.sym); return items.filter(q => q.atom || q.sym).concat(raw.length ? I.symbols(raw.flatMap(q => q.ss)) : []).sort((a, b) => a.b.x0 - b.b.x0); };
const seq = (items, H) => readLine(symsOf(items), H);

/* ---------------- one line of math ---------------- */
const pct = (a, q) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; };
const WORDS = ['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'log', 'ln', 'exp', 'lim'];
const OP = c => c === undefined || /^[=+\-×÷·≤≥≠<>±]$/.test(c);
function readLine(syms, H0){
  if (!syms.length) return null;
  const plain = syms.filter(q => !q.atom), H = pct(plain.map(q => q.b.h).filter(h => h > 0.3 * H0), 0.8) || H0;
  // baseline / middle of the normal-size symbols
  const big = plain.filter(q => q.b.h > 0.7 * H && !geom(q, H));
  const mid = median(big.map(q => q.b.cy)) || median(syms.map(q => q.cy || q.b.cy));
  let T = syms.map(q => { const b = q.b0 || q.b; if (q.atom) return {c: q.atom, p: q.conf == null ? 1 : q.conf, cand: [], b: q.b, ss: q.ss, k: q.k, h: b.h, cy: q.cy || b.cy}; const g = geom(q, H), r = g ? [{c: g, p: 1}] : I.classify(q.ss); return {c: r[0].c, p: r[0].p, cand: g ? [] : r.slice(0, 8), b, ss: q.ss, h: b.h, cy: b.cy, g: !!g}; });
  // two strokes that did not touch enough to be joined: / and \ make a y or an x
  for (let i = 0; i + 1 < T.length; i++){ const a = T[i], b = T[i + 1]; if (a.k || b.k || a.g || b.g || !/^[1/()\\vk]$/.test(a.c) || !/^[1/()]$/.test(b.c) || b.b.x0 - a.b.x1 > 0.12 * H || near(a.b, b.b) > 0.1 * H) continue; const ss = a.ss.concat(b.ss), r = I.classify(ss); if (/[xy4]/.test(r[0].c) && r[0].p > 0.75){ const bb = bboxOf(ss); T.splice(i, 2, {c: r[0].c, p: r[0].p, cand: r.slice(0, 8), b: bb, ss, h: bb.h, cy: bb.cy}); } }
  // a + with a line under it is ±
  for (let i = 0; i + 1 < T.length; i++){ const [a, b] = T[i].c === '+' ? [T[i], T[i + 1]] : [T[i + 1], T[i]]; if (a.k || b.k || a.c !== '+' && a.c !== 't' || b.c !== '-' || b.b.cy < a.b.cy + 0.25 * a.b.h || Math.min(a.b.x1, b.b.x1) - Math.max(a.b.x0, b.b.x0) < 0.6 * Math.min(a.b.w, b.b.w) || near(a.b, b.b) > 0.4 * H) continue; const ss = a.ss.concat(b.ss), bb = bboxOf(ss); T.splice(i, 2, {c: '±', p: 0.9, cand: [], b: bb, ss, h: bb.h, cy: bb.cy, g: true}); }
  T.forEach((q, i) => {
    q.sup = i > 0 && T[i - 1].k !== 'big' && !(T[i - 1].k === 'op') && (q.h < 0.75 * H && q.cy < mid - 0.3 * H || !q.k && q.b.y1 < mid + 0.05 * H && q.cy < mid - 0.42 * H || (p => !q.k && !p.k && !p.g && !/[-=+.·×÷(\/≤≥≠<>±]/.test(p.c) && q.b.y1 < p.b.y0 + 0.55 * p.b.h && q.cy < p.b.y0 + 0.22 * p.b.h && p.b.h > 0.5 * H || p.sup && Math.abs(q.cy - p.cy) < 0.35 * Math.min(p.b.h, q.b.h) && q.b.x0 - p.b.x1 < 0.5 * H && !/[-=+≤≥≠<>±]/.test(p.c))(T[i - 1])) && q.c !== '=' && !REL.includes(q.c) && q.k !== 'op' && !(q.c === '.' && !T[i - 1].sup) && !(q.k === 'frac' && q.h > 0.6 * H);
    if (q.c === '.' && !q.sup && Math.abs(q.cy - mid) < 0.22 * H && i && i < T.length - 1) q.c = '·';
  });
  settle(T, H);
  const text = emit(T), conf = T.reduce((a, q) => Math.min(a, q.p), 1), all = syms.flatMap(q => q.ss);
  return {kind: 'line', text: tidy(text), raw: text, conf, alts: T.map(q => ({c: q.c, p: q.p, alt: q.cand[1] && q.cand[1].c, b: q.b, sup: q.sup, ss: q.ss})), b: bboxOf(all), ss: all};
}
// the neighbours decide between shapes that look alike
function settle(T, H){
  const P = (q, c) => { const t = q && q.cand.find(z => z.c === c); return t ? t.p : 0; }, set = (q, c, p) => { q.c = c; q.p = Math.max(q.p * 0.5, p == null ? P(q, c) : p); };
  // 1 or /: by the slant of the main stroke; an operator cannot stand at the ends or beside another one
  T.forEach((q, i) => { if (q.c !== '1' && q.c !== '/' || q.k) return; const st = q.ss.reduce((a, t) => len(t) > len(a) ? t : a), A = st.p[0], B = st.p[st.p.length - 1], sl = Math.atan2(Math.abs(B[0] - A[0]), Math.abs(B[1] - A[1]) || 1e-9), l = T[i - 1], r = T[i + 1], free = !!l && !!r && !l.sup === !q.sup && !r.sup === !q.sup && !OP(l.c) && !OP(r.c) && l.c !== '(' && r.c !== ')' && l.c !== '/' && l.k !== 'big'; const want = free && sl > (/^\d$/.test(l.c) || l.c === ')' ? 0.25 : 0.14) ? '/' : '1'; if (want !== q.c) set(q, want, q.p); });
  // a relation or ± stands between two sides; ∂ only over or before another ∂ (∂/∂x): elsewhere they are the next best shape
  T.forEach((q, i) => { if (q.k || q.g || !/[≤≥≠<>±∂]/.test(q.c)) return; const l = T[i - 1], r = T[i + 1], ok = q.c === '∂' ? !l && (!r || !r.sup) && T.length <= 2 || q.p > 0.9 && !l : q.c === '±' ? r && !OP(r.c) : l && r && !OP(l.c) && !OP(r.c) && l.c !== '('; if (ok) return; const z = q.cand.find(t => !/[≤≥≠<>±∂]/.test(t.c)); if (z) set(q, z.c); });
  // names of functions: s i n, l o g… (o was read as 0, l as 1)
  for (let i = 0; i < T.length; i++) for (const w of WORDS){
    const L = T.slice(i, i + w.length); if (L.length < w.length || L.some(q => q.k || q.g || q.sup)) continue; if (L.some((q, k) => k && q.b.x0 - L[k - 1].b.x1 > 0.7 * H)) continue;
    const ps = L.map((q, k) => Math.max(P(q, w[k]) / PRIOR(w[k]), w[k] === 'o' ? P(q, '0') : w[k] === 'l' ? Math.max(P(q, '1'), P(q, '/')) : w[k] === 's' ? P(q, '5') * 0.5 : w[k] === 'i' ? P(q, '1') * 0.4 : w[k] === 'x' || w[k] === 'p' ? P(q, w[k]) : 0)), next = T[i + w.length];
    if (!next || Math.exp(ps.reduce((a, p) => a + Math.log(Math.max(p, 1e-4)), 0) / ps.length) < (w.length > 2 ? 0.22 : 0.4) || ps.filter(p => p < 0.03).length) continue;
    const ss = L.flatMap(q => q.ss); T.splice(i, w.length, {c: w, p: Math.min(1, Math.max(0.5, ...ps)), cand: [], b: bboxOf(ss), ss, h: H, cy: L[0].cy, k: 'fn'}); break;
  }
  // t or +
  T.forEach((q, i) => { if (q.k || q.c !== '+' && q.c !== 't') return; const l = T[i - 1], r = T[i + 1], side = (!l || OP(l.c) || l.c === '(' || l.k === 'fn' || l.k === 'big') + 2 * (!r || OP(r.c) || r.c === ')' ); if (q.c === '+' && side && side !== 1 && !(l && l.c === '+') && !(r && r.c === '+') && P(q, 't') > 0.01) set(q, 't'); else if (q.c === '+' && side === 1 && (!l || OP(l.c)) && P(q, 't') > 0.2) set(q, 't'); else if (q.c === 't' && !side && P(q, '+') > 0.12 && !(l && l.c === 'd')) set(q, '+'); });
  // dx at the end of an integral or a derivative
  if (T.some(q => q.k === 'big' && q.c[0] === '∫')) for (let i = 1; i < T.length; i++) if (!T[i].k && /[a-zθαβφωτ]/.test(T[i].c) && (i === T.length - 1 || T[i + 1].c === '=' || T[i + 1].c === '+') && !T[i - 1].k && P(T[i - 1], 'd') > 0.02) set(T[i - 1], 'd');
  // × between two operands looks like x: 2 × 3, x × 2, (…) × 4
  const num = q => q && !q.k && /^\d$/.test(q.c), opd = q => q && (q.k ? q.k === 'frac' || q.k === 'root' || q.k === 'fn' : /^[\da-z(πθαβγδελμρστφψωΩΔ]$/.test(q.c));
  for (let i = 0; i < T.length; i++){ if (T[i].c !== 'x' || T[i].k || T[i].sup) continue; let j = i; while (T[j + 1] && T[j + 1].c === 'x' && !T[j + 1].k && !T[j + 1].sup) j++; const n = j - i + 1, l = T[i - 1], r = T[j + 1];
    if (n === 1){ if ((num(l) || l && l.c === ')' || l && (l.k === 'frac' || l.k === 'root')) && r && !r.sup && (num(r) || r.k === 'frac' && !num(l) || l.c === ')' && r.c === '(')) T[i].c = '×'; }
    else if (n === 2) { if (opd(l) && l.c !== '(' || l && l.c === ')') T[i].c = '×'; else T[i + 1].c = '×'; if (!r && T[j].c === '×') T[j].c = 'x'; } else if (n === 3) T[i + 1].c = '×'; i = j; }
  // a letter that cannot be there: 5 not s between digits, 9 not g, 2 not z, 6 not b
  const twin = {s: '5', g: '9', z: '2', b: '6', i: '1', a: '9'}; T.forEach((q, i) => { const c = twin[q.c]; if (c && !q.k && (num(T[i - 1]) || num(T[i + 1]) && !q.sup) && P(q, c) > 0.12) set(q, c); });
}
function emit(T){
  let o = '', i = 0; const wrapLast = [];
  while (i < T.length){
    const q = T[i]; if (q.sup){ let j = i; while (j < T.length && (T[j].sup || T[j].c === '-' && T[j + 1] && T[j + 1].sup && T[j].cy < T[j + 1].cy + T[j + 1].h * 0.6 && T[j].b.w < T[j + 1].h * 1.6 && T[j].cy < T[i].cy + T[i].h * 0.6)) j++; const L = T.slice(i, j).map(t => Object.assign({}, t, {sup: false})), e = emit(L); if (wrapLast.length && wrapLast[wrapLast.length - 1][1] === o.length){ const [a] = wrapLast.pop(); o = o.slice(0, a) + `(${o.slice(a)})`; } o += '^' + (one(e) ? e : `(${e})`); i = j; continue; }
    if (q.k === 'frac'){ const a = o.length, r = T[i + 1], alone = /[/÷^\da-zπθαβγδελμρστφψωΩΔ)]$/.test(o) || r && !r.sup && !/^[=+\-)×÷·≤≥≠<>±]$/.test(r.c) && !(r.c === 'd' && T.some(t => t.k === 'big')); o += alone ? `(${q.c})` : q.c; if (!alone) wrapLast.push([a, o.length]); i++; continue; }
    if (q.k === 'fn'){ // sin x, sin 2x, sin² x: the argument gets its brackets
      let j = i + 1, e = ''; if (T[j] && T[j].sup){ let m = j; while (T[m] && T[m].sup) m++; const x = emit(T.slice(j, m).map(t => Object.assign({}, t, {sup: false}))); e = '^' + (one(x) ? x : `(${x})`); j = m; }
      let arg = '', k = j, d = 0; if (T[j] && T[j].c === '('){ for (; k < T.length; k++){ if (T[k].c === '(') d++; if (T[k].c === ')' && !--d){ k++; break; } } arg = emit(T.slice(j, k)); if (d) arg += ')'; } else { while (k < T.length && !/^[=+\-)×÷·≤≥≠<>±]$/.test(T[k].c) && T[k].k !== 'fn' && !(T[k].c === 'd' && T[k + 1] && k + 2 >= T.length && k > j)) k++; arg = `(${emit(T.slice(j, k))})`; }
      const w = q.c === 'lim' ? 'lim' : q.c; if (arg === '()') arg = ''; o += e ? `(${w}${arg})${e}` : w + arg; i = k; continue; }
    if (q.k === 'big'){ o += q.c + ' '; i++; continue; }
    o += q.c; i++;
  }
  return o;
}
// "2x+3" style cleanup: wrap multi-character exponents, fix "--" and leading "+"
function tidy(s){
  s = s.replace(/\(*∂\)?\/\(?∂([a-zθαβφω])\)*/g, '∂/∂$1').replace(/--/g, '=').replace(/\.{2,}/g, '.');
  return s;
}
I.tidy = tidy;

// exponents that were taken for a line of their own go back to what they stand on
function joinSup(rows, H){
  for (let i = 0; i + 1 < rows.length; i++){
    const A = rows[i], B = rows[i + 1], on = q => B.items.concat(A.items.filter(t => t.up)).some(b => b !== q && q.b.x0 > b.b.x0 + 0.4 * b.b.w && q.b.x0 - b.b.x1 < 0.95 * H && (b.up || q.b.cy < b.b.y0 + 0.35 * b.b.h && q.b.y1 > b.b.y0 - 0.5 * H));
    const L = [...A.items].sort((a, b) => a.b.x0 - b.b.x0); L.forEach(q => { q.up = q.b.h < 1.1 * H && on(q); });
    if (L.every(q => q.up)){ B.items.push(...L); rows.splice(i, 1); i--; } L.forEach(q => delete q.up);
  }
  return rows;
}
I.analyze = strokes => I.blocks(strokes).flatMap(blk => {
  const t = readTable(blk); if (t) return [Object.assign(t, {b: blk.b, ss: blk.ss})];
  // fractions, roots, sums and integrals: each becomes one piece of its line
  const up = blk.ss.map(s => bboxOf([s])).filter(b => b.h > 0.3 * b.w && b.h > 0.4 * blk.H).map(b => b.h), HL = Math.max(blk.H, Math.min(pct(up, 0.7), 2.2 * blk.H)), lay = layout(blk.ss, HL);
  if (lay.found || lay.items.some(q => q.atom || q.sym)){
    const syms = symsOf(lay.items), Hs = pct(syms.filter(q => !q.atom).map(q => q.b.h), 0.8) || blk.H, cy = q => q.cy || (q.b0 || q.b).cy, rows = [];
    // the tall pieces place the lines first, then the rest joins the nearest one
    [...syms].sort((a, b) => (b.b.h - a.b.h)).forEach(q => { const hit = rows.map(r => [Math.abs(cy(q) - r.cy) / Math.max(0.75 * Hs, 0.55 * r.h), r]).filter(t => t[0] < 1).sort((a, b) => a[0] - b[0])[0]; if (hit) hit[1].items.push(q); else rows.push({cy: cy(q), h: q.b.h, items: [q]}); });
    return joinSup(rows.sort((a, b) => a.cy - b.cy), Hs).map(r => { const l = readLine(r.items.sort((a, b) => a.b.x0 - b.b.x0), Hs); if (l && r.items.some(q => q.atom && q.k !== 'op')) l.struct = true; return l; }).filter(Boolean);
  }
  // otherwise split the block into written lines; runs of 0/1 rows inside it can still be a table
  const tall = pct(blk.ss.map(s => bboxOf([s])).filter(b => b.h > 0.5 * b.w).map(b => b.h), 0.75) || blk.H, rules = I.rules(blk.ss, blk.H).filter(s => { const b = bboxOf([s]); return b.w > b.h || b.h > 1.6 * tall; }), ink = blk.ss.filter(s => !rules.includes(s));
  const syms = I.symbols(ink), Hs = pct(syms.map(q => q.b.h), 0.8) || blk.H;
  // the taller signs lay out the lines, the smaller ones join the nearest
  const rows = [], body = q => q.b.h > 0.55 * Hs && q.b.h < 1.7 * Hs; [...syms].sort((a, b) => body(b) - body(a) || a.b.cy - b.b.cy).forEach(q => { let best = null, m = 1; rows.forEach(r => { const d = Math.abs(q.b.cy - r.cy) / (0.75 * Hs); if (d < m){ m = d; best = r; } }); if (!best) best = rows.find(r => q.b.h < 2.5 * Hs && q.b.y0 + 0.1 * q.b.h < r.cy && q.b.y1 - 0.1 * q.b.h > r.cy); if (best){ best.items.push(q); best.cy = median(best.items.filter(t => t.b.h > 0.6 * Hs).map(t => t.b.cy)) || best.cy; } else rows.push({cy: q.b.cy, items: [q]}); });
  // a tall letter (y, brackets) caught between two rows joins the one it runs through or next to
  for (let i = 0; i < rows.length; i++) for (let j = 0; j < rows.length; j++){ const A = rows[i], B = rows[j]; if (A === B || !A || !B || A.items.length > 2 || B.items.length < 2 || !A.items.every(q => { const n = B.items.filter(t => Math.max(q.b.x0 - t.b.x1, t.b.x0 - q.b.x1) < 2.2 * Hs), ov = t => Math.min(q.b.y1, t.b.y1) - Math.max(q.b.y0, t.b.y0); return n.length && !B.items.some(t => Math.min(q.b.x1, t.b.x1) - Math.max(q.b.x0, t.b.x0) > 0.5 * Math.min(q.b.w, t.b.w)) && (n.some(t => ov(t) > 0.45 * Math.min(q.b.h, t.b.h) && t.b.h > 0.4 * Hs) || B.items.length > 2 && B.items.filter(t => t.b.h > 0.4 * Hs && ov(t) > 0.6 * Math.min(q.b.h, t.b.h)).length > 1); })) continue; B.items.push(...A.items); rows.splice(i, 1); i = -1; break; }
  joinSup(rows.sort((a, b) => a.cy - b.cy), Hs);
  rows.forEach(r => { r.tab = r.items.length >= 2 && r.items.every(q => !geom(q, Hs) && I.classify(q.ss, ['0', '1', 'x'])[0].raw > 0.3); });
  const out = [];
  for (let i = 0; i < rows.length;){
    if (rows[i].tab){
      let j = i; while (j + 1 < rows.length && rows[j + 1].tab) j++;
      const h0 = i > 0 && !rows[i - 1].tab && !rows[i - 1].used ? i - 1 : i;
      if (j - i + 1 >= 2){
        const part = rows.slice(h0, j + 1), ss = part.flatMap(r => r.items.flatMap(q => q.ss)), bb = bboxOf(ss);
        const rl = rules.filter(s => { const q = bboxOf([s]); return q.cy > bb.y0 - Hs && q.cy < bb.y1 + Hs; });
        const tb = readTable({ss: ss.concat(rl), H: blk.H});
        if (tb){ if (h0 < i){ const k = out.findIndex(o => o.row === rows[h0]); if (k >= 0) out.splice(k, 1); } part.forEach(r => r.used = true); out.push(Object.assign(tb, {b: bboxOf(ss.concat(rl)), ss: ss.concat(rl)})); i = j + 1; continue; }
      }
    }
    const l = readLine(rows[i].items.sort((a, b) => a.b.x0 - b.b.x0), Hs); if (l){ l.row = rows[i]; out.push(l); }
    i++;
  }
  return out;
});

/* ---------------- maths on the recognised text ---------------- */
const MATH = () => root.math || (typeof globalThis !== 'undefined' && globalThis.math);
const fmt = (x, s = 6) => { if (!isFinite(x)) return String(x); if (Math.abs(x) < 1e-10) return '0'; const r = Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : String(+x.toPrecision(s)); return r.replace('-', '−'); };
// fraction when it is a simple one
const frac = x => { for (let d = 1; d <= 64; d++){ const n = Math.round(x * d); if (Math.abs(n / d - x) < 1e-9) return d === 1 ? fmt(n) : `${n < 0 ? '−' : ''}${Math.abs(n)}/${d}`; } return fmt(x); };
I.fmt = fmt; I.frac = frac;
// make text math.js can parse: implicit multiplication, unicode minus, f(x) notation
function mathText(s){
  return s.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/')
    .replace(/(\d)\s*(?=[a-z(])/gi, '$1*').replace(/\)\s*(?=[\da-z(])/gi, ')*')
    .replace(/\b([xy])(?=[\dx(])/g, '$1*').replace(/\b([xy])\*\*/g, '$1*');
}
I.mathText = mathText;
function compile(expr, v = 'x'){ const m = MATH(), node = m.parse(mathText(expr)), c = node.compile(); return {node, f: x => { const r = c.evaluate({[v]: x}); return typeof r === 'number' ? r : (r && r.re != null && Math.abs(r.im) < 1e-12 ? r.re : NaN); }}; }
function rootsOf(f, a = -100, b = 100, n = 4000){
  const out = [], h = (b - a) / n; let x0 = a, y0 = f(a);
  for (let i = 1; i <= n; i++){
    const x1 = a + i * h, y1 = f(x1);
    if (isFinite(y0) && isFinite(y1)){
      if (y0 === 0) out.push(x0);
      else if (y0 * y1 < 0 && Math.abs(y1 - y0) < 1e6){ let lo = x0, hi = x1, fl = y0; for (let k = 0; k < 80; k++){ const m = (lo + hi) / 2, fm = f(m); if (fl * fm <= 0) hi = m; else { lo = m; fl = fm; } } const r = (lo + hi) / 2; if (Math.abs(f(r)) < 1e-6 * (1 + Math.abs(y0) + Math.abs(y1))) out.push(r); }
    }
    x0 = x1; y0 = y1;
  }
  return out.filter((r, i) => !i || Math.abs(r - out[i - 1]) > 1e-7).map(r => Math.abs(r - Math.round(r)) < 1e-9 ? Math.round(r) : r);
}
// polynomial coefficients by sampling (degree ≤ 4), or null
function poly(f){
  const xs = [-2, -1, 0, 1, 2, 3], ys = xs.map(f); if (ys.some(y => !isFinite(y))) return null;
  for (let d = 0; d <= 4; d++){
    // fit with the first d+1 points (Lagrange → coefficients via Vandermonde)
    const A = [], b = [];
    for (let i = 0; i <= d; i++){ A.push(Array.from({length: d + 1}, (_, k) => xs[i] ** (d - k))); b.push(ys[i]); }
    const c = gauss(A, b); if (!c) continue;
    const ok = [0.5, 1.7, -3.3, 4.1, 7].every(x => { const y = f(x), p = c.reduce((s, ck) => s * x + ck, 0); return Math.abs(y - p) < 1e-7 * (1 + Math.abs(y)); });
    if (ok) return c.map(v => Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v);
  }
  return null;
}
function gauss(A, b){ const n = A.length, M = A.map((r, i) => [...r, b[i]]); for (let c = 0; c < n; c++){ let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-12) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++){ if (r === c) continue; const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; } } return M.map((r, i) => r[n] / r[i]); }
I.poly = poly; I.rootsOf = rootsOf;
const term = (c, p, first) => { if (Math.abs(c) < 1e-12) return ''; const s = c < 0 ? (first ? '−' : ' − ') : (first ? '' : ' + '), a = Math.abs(c), k = p === 0 ? fmt(a) : (Math.abs(a - 1) < 1e-12 ? '' : fmt(a)); return s + k + (p === 0 ? '' : p === 1 ? 'x' : `x<sup>${p}</sup>`); };
const polyStr = c => { const d = c.length - 1; let s = '', first = true; c.forEach((ck, i) => { const t = term(ck, d - i, first); if (t){ s += t; first = false; } }); return s || '0'; };
I.polyStr = polyStr;

// equation in one unknown (x or y): steps + answer
I.solveEq = text => {
  const [L, R, extra] = text.split('='); if (extra != null || L == null || R == null || !L.trim() || !R.trim()) throw new Error('An equation needs exactly one “=”.');
  const v = /x/.test(text) ? 'x' : /y/.test(text) ? 'y' : null; if (!v) { const m = MATH(), a = m.evaluate(mathText(L)), b = m.evaluate(mathText(R)); return {kind: 'check', ans: Math.abs(a - b) < 1e-9, steps: [[`${fmt(a)} ${Math.abs(a - b) < 1e-9 ? '=' : '≠'} ${fmt(b)}`]]}; }
  const fl = compile(L, v).f, fr = compile(R, v).f, g = x => fl(x) - fr(x);
  const c = poly(g), steps = [];
  const V = v;
  if (c){
    const d = c.length - 1;
    if (d === 0) return {kind: 'none', steps: [[Math.abs(c[0]) < 1e-12 ? 'Both sides are always equal: every value is a solution.' : 'The unknown cancels out and the sides differ: no solution.']], ans: []};
    if (d === 1){
      const [a, b] = c, cl = poly(fl), cr = poly(fr);
      if (cl && cr && cl.length <= 2 && cr.length <= 2){
        const al = cl.length === 2 ? cl[0] : 0, bl = cl[cl.length - 1], ar = cr.length === 2 ? cr[0] : 0, br = cr[cr.length - 1];
        const kx = (k, first) => { if (!k) return ''; const sg = k < 0 ? (first ? '−' : ' − ') : (first ? '' : ' + '), m = Math.abs(k); return sg + (m === 1 ? '' : fmt(m)) + V; };
        const kn = (k, first) => { if (!k && !first) return ''; const sg = k < 0 ? (first ? '−' : ' − ') : (first ? '' : ' + '); return sg + fmt(Math.abs(k)); };
        const lhs = (kx(al, true) + kx(-ar, !al)) || '0', rhs = kn(br, true) + kn(-bl, false);
        steps.push(`Collect the ${V} terms on the left and the numbers on the right:`);
        if (al && ar || bl && br || (!al && ar) || bl) steps.push(`${lhs} = ${rhs}`);
        steps.push(`${kx(a, true)} = ${fmt(-b)}`);
      } else steps.push(`Rearranged: ${fmt(a)}${V} ${b < 0 ? '−' : '+'} ${fmt(Math.abs(b))} = 0`);
      const x = -b / a;
      steps.push(`${Math.abs(a) === 1 ? (a < 0 ? 'Multiply by −1' : 'So') : `Divide by ${fmt(a)}`}: <b>${V} = ${frac(x)}</b>${frac(x).includes('/') ? ` ≈ ${fmt(x)}` : ''}`);
      steps.push(`Check: left = ${fmt(fl(x))}, right = ${fmt(fr(x))} ✓`);
      return {kind: 'linear', v: V, ans: [x], steps};
    }
    if (d === 2){
      const [a, b, k] = c, D = b * b - 4 * a * k;
      steps.push(`Standard form: ${polyStr(c).replace(/x/g, V)} = 0  (a = ${fmt(a)}, b = ${fmt(b)}, c = ${fmt(k)})`);
      steps.push(`Discriminant Δ = b² − 4ac = ${b < 0 ? `(${fmt(b)})` : fmt(b)}² − 4(${fmt(a)})(${fmt(k)}) = ${fmt(D)}`);
      if (D < -1e-12){ const re = -b / (2 * a), im = Math.sqrt(-D) / (2 * Math.abs(a)); steps.push(`Δ < 0 ⇒ no real roots; complex: ${V} = ${Math.abs(re) > 1e-12 ? fmt(re) + ' ± ' : '±'}${im === 1 ? '' : fmt(im)}i`); return {kind: 'quadratic', v: V, ans: [], complex: [re, im], steps}; }
      const r1 = (-b + Math.sqrt(D)) / (2 * a), r2 = (-b - Math.sqrt(D)) / (2 * a);
      steps.push(`${V} = (−b ± √Δ) / 2a = (${fmt(-b)} ± ${fmt(Math.sqrt(D))}) / ${fmt(2 * a)}`);
      steps.push(Math.abs(D) < 1e-12 ? `<b>${V} = ${frac(r1)}</b> (double root)` : `<b>${V} = ${frac(r1)}</b>  or  <b>${V} = ${frac(r2)}</b>`);
      return {kind: 'quadratic', v: V, ans: Math.abs(D) < 1e-12 ? [r1] : [r1, r2].sort((p, q) => p - q), steps};
    }
  }
  const rs = rootsOf(g);
  steps.push(`${c ? `Polynomial of degree ${c.length - 1}: ${polyStr(c).replace(/x/g, V)} = 0. ` : ''}No simple formula used here: solved numerically (sign changes of left − right on −100…100, then bisection).`);
  steps.push(rs.length ? rs.map(r => `<b>${V} ≈ ${fmt(r)}</b>`).join(',  ') : 'No real solution found in −100…100.');
  return {kind: 'numeric', v: V, ans: rs, steps};
};

// study a function y = f(x): intercepts, derivative, stationary points
I.studyFn = expr => {
  const m = MATH(), {node, f} = compile(expr), steps = [];
  const shown = node.toString().replace(/\s*\*\s*/g, '·').replace(/-/g, '−');
  steps.push(`f(x) = ${shown}`);
  const c = poly(f);
  if (c) steps.push(`Polynomial of degree ${c.length - 1}: f(x) = ${polyStr(c)}`);
  const y0 = f(0); steps.push(isFinite(y0) ? `y-intercept: f(0) = <b>${fmt(y0)}</b>` : 'f(0) is undefined (no y-intercept).');
  let rs;
  if (c && c.length === 3){ const r = I.solveEq(`${expr}=0`); rs = r.ans; steps.push(`Roots (f(x) = 0, quadratic formula): ${rs.length ? rs.map(x => `<b>x = ${frac(x)}</b>`).join(', ') : 'none (Δ < 0)'}`); }
  else { rs = rootsOf(f); steps.push(`Roots (f(x) = 0): ${rs.length ? rs.map(x => `<b>x ≈ ${fmt(x)}</b>`).join(', ') : 'none in −100…100'}`); }
  let d1;
  try { d1 = m.derivative(mathText(expr), 'x'); } catch (e) { d1 = null; }
  const out = {roots: rs, y0, steps, expr: mathText(expr)};
  if (d1){
    const ds = d1.toString().replace(/\s*\*\s*/g, '·').replace(/-/g, '−'), df = d1.compile(), fd = x => { const r = df.evaluate({x}); return typeof r === 'number' ? r : NaN; };
    steps.push(`Derivative: f′(x) = ${ds}`);
    const cp = rootsOf(fd), d2 = m.derivative(d1, 'x').compile(), f2 = x => d2.evaluate({x});
    const pts = cp.slice(0, 6).map(x => { const s = f2(x), y = f(x); return {x, y, kind: s > 1e-9 ? 'minimum' : s < -1e-9 ? 'maximum' : 'inflection / flat'}; });
    steps.push(pts.length ? `Stationary points (f′(x) = 0): ` + pts.map(p => `x = ${fmt(p.x)} → f = ${fmt(p.y)} (<b>${p.kind}</b>, f″ ${p.kind === 'minimum' ? '> 0' : p.kind === 'maximum' ? '< 0' : '= 0'})`).join('; ') : 'No stationary points: f′(x) ≠ 0 everywhere in −100…100.');
    out.stat = pts; out.d1 = ds;
  }
  if (c && c.length > 1){ const lead = c[0], deg = c.length - 1; steps.push(`End behaviour: as x → +∞, f → ${lead > 0 ? '+∞' : '−∞'}; as x → −∞, f → ${(lead > 0) === (deg % 2 === 0) ? '+∞' : '−∞'}.`); }
  return out;
};

// decide what a recognised line is and work on it
I.work = text => {
  const t = text.replace(/\s+/g, '');
  if (!t) return null;
  let m;
  if ((m = t.match(/^(?:y|f\(x\))=(.+)$/)) && /x/.test(m[1])) return {kind: 'function', expr: m[1], res: I.studyFn(m[1])};
  if (t.includes('=')) return {kind: 'equation', res: I.solveEq(t)};
  if (/x/.test(t)) return {kind: 'function', expr: t, res: I.studyFn(t)};
  const v = MATH().evaluate(mathText(t)); return {kind: 'value', res: {ans: v, steps: [`${t} = <b>${fmt(typeof v === 'number' ? v : NaN)}</b>`]}};
};

/* ---------------- logic from a truth table ---------------- */
// K-map layout (Gray code): rows × cols and the minterm in each cell
I.kmapLayout = n => {
  const G1 = [0, 1], G2 = [0, 1, 3, 2];
  const rv = n === 2 ? 1 : n === 3 ? 1 : 2, cv = n - rv, rg = rv === 1 ? G1 : G2, cg = cv === 1 ? G1 : G2;
  return {rv, cv, rows: rg, cols: cg, cell: (i, j) => (rg[i] << cv) | cg[j]};
};
// circuit for the logic simulator: SOP with 2-input gates (chains for longer terms)
I.sopCircuit = (names, primes, out = 'F') => {
  let id = 1; const P = [], W = [], n = names.length;
  const add = (t, x, y, lab = '') => { const p = {id: id++, t, x, y, lab, v: 0}; P.push(p); return p.id; };
  const w = (a, b, p = 0) => W.push({id: 1000 + W.length, a, b, p});
  const ins = names.map((nm, i) => add('IN', 40, 40 + i * 90, nm)), nots = {};
  const lit = (i, pos) => { if (pos) return ins[i]; if (!nots[i]){ nots[i] = add('NOT', 170, 40 + i * 90 + 40); w(ins[i], nots[i]); } return nots[i]; };
  const chain = (t, srcs, x, y) => { if (srcs.length === 1) return srcs[0]; let g = add(t, x, y); w(srcs[0], g, 0); w(srcs[1], g, 1); for (let k = 2; k < srcs.length; k++){ const g2 = add(t, x + 130 * (k - 1), y + 10); w(g, g2, 0); w(srcs[k], g2, 1); g = g2; } return g; };
  const terms = primes.map((p, ti) => { const lits = []; for (let i = 0; i < n; i++){ const bit = 1 << (n - 1 - i); if (p.m & bit) continue; lits.push(lit(i, !!(p.v & bit))); } return {lits, ti}; });
  const tx = 320, outs = terms.map(({lits, ti}) => lits.length ? chain('AND', lits, tx, 30 + ti * 100) : null);
  let src;
  if (!primes.length){ src = null; }
  else if (outs.some(o => o == null)){ src = add('OR', tx, 30); w(ins[0], src, 0); w(lit(0, false), src, 1); } // F = 1: A + A′
  else src = chain('OR', outs, tx + 130 * Math.max(1, Math.max(...terms.map(t => t.lits.length)) - 1) + 150, 60 + (primes.length - 1) * 50);
  const o = add('OUT', 900, 60 + (primes.length - 1) * 50, out);
  if (src != null) w(src, o);
  return {parts: P, wires: W};
};

root.ink = I;
if (typeof module !== 'undefined') module.exports = I;
})(typeof window !== 'undefined' ? (window.EC = window.EC || {}) : globalThis);
