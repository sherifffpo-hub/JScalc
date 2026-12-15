/* JScalc Lab: draws the figure model built by ml-plot.js on a canvas, in MATLAB's look:
   2-D axes with nice ticks, grids, legends and colorbars; log scales; polar axes; bars, histograms, stems,
   areas, patches, error bars, quivers, images, contours (lines and filled); 3-D lines, scatter, surf and mesh
   with painter's sorting and a rotatable view. */
(function(){
'use strict';
const EC = window.EC = window.EC || {};
const FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif';
const INK = '#262626', GRID = 'rgba(38,38,38,.15)';
const rgb = (c, a = 1) => !c ? 'transparent' : `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;
const DASH = {'-': [], '--': [6, 4], ':': [1.5, 3], '-.': [6, 3, 1.5, 3]};
const TEX = {'\\pi': 'π', '\\theta': 'θ', '\\omega': 'ω', '\\Omega': 'Ω', '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\delta': 'δ', '\\Delta': 'Δ', '\\mu': 'µ', '\\sigma': 'σ', '\\lambda': 'λ', '\\phi': 'φ', '\\tau': 'τ', '\\epsilon': 'ε', '\\zeta': 'ζ', '\\infty': '∞', '\\circ': '°', '\\times': '×', '\\pm': '±', '\\leq': '≤', '\\geq': '≥'};
const SUP = {'0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺', 'n': 'ⁿ'};
const SUB = {'0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉'};
function tex(s){
  if (!s) return '';
  s = String(s).replace(/\\[A-Za-z]+/g, m => TEX[m] || m.slice(1));
  s = s.replace(/\^\{([^}]*)\}|\^(.)/g, (m, a, b) => { const t = a != null ? a : b; return [...t].every(ch => SUP[ch]) ? [...t].map(ch => SUP[ch]).join('') : '^' + t; });
  s = s.replace(/_\{([^}]*)\}|_(\d)/g, (m, a, b) => { const t = a != null ? a : b; return [...t].every(ch => SUB[ch]) ? [...t].map(ch => SUB[ch]).join('') : '_' + t; });
  return s;
}
const PARULA = [[0.2422,0.1504,0.6603],[0.2803,0.2782,0.9221],[0.2440,0.4358,0.9988],[0.1540,0.5902,0.9218],[0.0297,0.7082,0.8163],[0.1938,0.7758,0.6251],[0.5044,0.7993,0.3480],[0.8634,0.7406,0.1596],[0.9892,0.8136,0.1885],[0.9769,0.9839,0.0805]];
function cmap(fig, t){
  const L = fig && fig.cmapData && fig.cmapData.length ? fig.cmapData : PARULA; if (!(t >= 0)) t = 0; if (t > 1) t = 1;
  if (L.length === 1) return L[0];
  const x = t * (L.length - 1), i = Math.min(L.length - 2, Math.floor(x)), f = x - i;
  return [0, 1, 2].map(j => L[i][j] + f * (L[i + 1][j] - L[i][j]));
}

/* ---------- ticks ---------- */
function niceStep(range, n){ const raw = range / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
function ticksFor(lo, hi, n){ if (!(hi > lo)) return []; const st = niceStep(hi - lo, n), out = []; for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v); return out; }
function autoRange(lo, hi, n, tight){
  if (!isFinite(lo) || !isFinite(hi)){ lo = 0; hi = 1; }
  if (hi - lo <= Math.abs(hi) * 1e-12){ const d = lo === 0 ? 1 : Math.abs(lo) * 0.1; lo -= d; hi += d; }
  if (tight) return [lo, hi];
  const st = niceStep(hi - lo, n); return [Math.floor(lo / st + 1e-9) * st, Math.ceil(hi / st - 1e-9) * st];
}
function logRange(lo, hi){ if (!(lo > 0)) lo = hi > 0 ? hi / 100 : 0.1; if (!(hi > 0)) hi = 1; let a = Math.floor(Math.log10(lo) + 1e-9), b = Math.ceil(Math.log10(hi) - 1e-9); if (a === b){ a--; b++; } return [Math.pow(10, a), Math.pow(10, b)]; }
function tickLabels(ticks){
  if (!ticks.length) return {labels: [], exp: 0};
  const mx = Math.max(...ticks.map(Math.abs)); let exp = 0;
  if (mx >= 1e5 || (mx > 0 && mx < 1e-3)) exp = Math.floor(Math.log10(mx));
  const sc = Math.pow(10, exp), vals = ticks.map(t => t / sc), st = vals.length > 1 ? Math.abs(vals[1] - vals[0]) : 1;
  let dec = Math.max(0, -Math.floor(Math.log10(st) + 1e-9)); if (Math.abs(st * Math.pow(10, dec) - Math.round(st * Math.pow(10, dec))) > 1e-6) dec++;
  return {labels: vals.map(v => { const s = v.toFixed(Math.min(dec, 10)); return /^-?0(\.0+)?$/.test(s) ? '0' : s; }), exp};
}

/* ---------- bounds ---------- */
function extend(b, x, y){ if (isFinite(x)){ if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; } if (isFinite(y)){ if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; } }
function bounds2(ax){
  const b = {x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, tightX: false, tightY: false};
  const lx = ax.xscale === 'log', ly = ax.yscale === 'log';
  const add = (x, y) => extend(b, lx && !(x > 0) ? NaN : x, ly && !(y > 0) ? NaN : y);
  for (const s of ax.series){
    switch (s.type){
      case 'line': case 'scatter': case 'errorbar': case 'stem':
        for (let i = 0; i < s.x.length; i++) add(s.x[i], s.y[i]);
        if (s.type === 'errorbar') for (let i = 0; i < s.x.length; i++){ add(s.x[i], s.y[i] - s.lo[i]); add(s.x[i], s.y[i] + s.hi[i]); }
        if (s.type === 'stem') add(s.x[0], 0);
        break;
      case 'area': for (let i = 0; i < s.x.length; i++){ add(s.x[i], s.y[i]); add(s.x[i], s.base[i]); } break;
      case 'patch': for (let i = 0; i < s.x.length; i++) add(s.x[i], s.y[i]); break;
      case 'quiver': for (let i = 0; i < s.x.length; i++){ add(s.x[i], s.y[i]); } break;
      case 'bar': {
        const xs = s.x, dx = xs.length > 1 ? Math.min(...xs.slice(1).map((v, k) => v - xs[k])) : 1;
        for (let i = 0; i < xs.length; i++){
          const row = s.y[i]; let pos = 0, neg = 0;
          for (const v of row){ if (s.stacked){ if (v >= 0) pos += v; else neg += v; } else { pos = Math.max(pos, v); neg = Math.min(neg, v); } }
          if (s.horiz){ add(pos, xs[i] - dx * 0.5); add(neg, xs[i] + dx * 0.5); } else { add(xs[i] - dx * 0.5, pos); add(xs[i] + dx * 0.5, neg); }
        }
        break;
      }
      case 'hist': add(s.edges[0], 0); add(s.edges[s.edges.length - 1], Math.max(...s.counts)); b.tightX = true; break;
      case 'image': { const nc = s.C[0].length, nr = s.C.length, dx = nc > 1 ? (s.x[1] - s.x[0]) / (nc - 1) : 1, dy = nr > 1 ? (s.y[1] - s.y[0]) / (nr - 1) : 1; add(s.x[0] - dx / 2, s.y[0] - dy / 2); add(s.x[1] + dx / 2, s.y[1] + dy / 2); b.tightX = b.tightY = true; break; }
      case 'contour': case 'surf': for (const r of s.X) for (const x of r) add(x, NaN); for (const r of s.Y) for (const y of r) add(NaN, y); b.tightX = b.tightY = true; break;
      case 'text': add(s.x, s.y); break;
      case 'refline': break;
    }
  }
  return b;
}

/* ---------- markers ---------- */
function marker(c, m, x, y, size, stroke, fill){
  const r = Math.max(2, size / 2.2);
  c.beginPath();
  switch (m){
    case 'o': c.arc(x, y, r, 0, 2 * Math.PI); break;
    case '.': c.arc(x, y, Math.max(1.5, r / 2.5), 0, 2 * Math.PI); fill = fill || stroke; break;
    case 's': c.rect(x - r, y - r, 2 * r, 2 * r); break;
    case 'd': c.moveTo(x, y - r * 1.2); c.lineTo(x + r, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r, y); c.closePath(); break;
    case '^': c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.8); c.lineTo(x - r, y + r * 0.8); c.closePath(); break;
    case 'v': c.moveTo(x, y + r); c.lineTo(x + r, y - r * 0.8); c.lineTo(x - r, y - r * 0.8); c.closePath(); break;
    case '<': c.moveTo(x - r, y); c.lineTo(x + r * 0.8, y - r); c.lineTo(x + r * 0.8, y + r); c.closePath(); break;
    case '>': c.moveTo(x + r, y); c.lineTo(x - r * 0.8, y - r); c.lineTo(x - r * 0.8, y + r); c.closePath(); break;
    case '+': c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); break;
    case 'x': c.moveTo(x - r * .8, y - r * .8); c.lineTo(x + r * .8, y + r * .8); c.moveTo(x + r * .8, y - r * .8); c.lineTo(x - r * .8, y + r * .8); break;
    case '*': for (let k = 0; k < 3; k++){ const a = k * Math.PI / 3; c.moveTo(x - r * Math.cos(a), y - r * Math.sin(a)); c.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } break;
    case '_': c.moveTo(x - r, y); c.lineTo(x + r, y); break;
    case '|': c.moveTo(x, y - r); c.lineTo(x, y + r); break;
    case 'p': case 'h': { const n = m === 'p' ? 5 : 6; for (let k = 0; k < 2 * n; k++){ const a = -Math.PI / 2 + k * Math.PI / n, rr = k % 2 ? r * 0.45 : r * 1.1; const px = x + rr * Math.cos(a), py = y + rr * Math.sin(a); if (k) c.lineTo(px, py); else c.moveTo(px, py); } c.closePath(); break; }
    default: return;
  }
  if (fill && !'+x*_|'.includes(m)){ c.fillStyle = fill; c.fill(); }
  c.strokeStyle = stroke; c.stroke();
}
const lwPx = lw => Math.max(1, (lw || 0.5) * 1.8);

/* ---------- text helpers ---------- */
// TeX-like labels: \greek, x^2, x^{-1}, y_1, y_{max} drawn as raised / lowered smaller text
function segs(line){
  line = line.replace(/\\[A-Za-z]+/g, m => TEX[m] || m.slice(1));
  const out = []; let i = 0, buf = '';
  const inner = t => t.replace(/\^\{([^}]*)\}|\^(.)/g, (m, a, b) => { const q = a != null ? a : b; return [...q].every(ch => SUP[ch]) ? [...q].map(ch => SUP[ch]).join('') : q; }).replace(/[{}]/g, '');
  while (i < line.length){
    const ch = line[i];
    if ((ch === '^' || ch === '_') && i + 1 < line.length){
      if (buf){ out.push({t: buf, k: 0}); buf = ''; }
      let t;
      if (line[i + 1] === '{'){ let d = 0, j = i + 1; for (; j < line.length; j++){ if (line[j] === '{') d++; else if (line[j] === '}' && --d === 0) break; } t = line.slice(i + 2, j); i = j + 1; }
      else { t = line[i + 1]; i += 2; }
      out.push({t: inner(t), k: ch === '^' ? 1 : -1}); continue;
    }
    if (ch === '{' || ch === '}'){ i++; continue; }
    buf += ch; i++;
  }
  if (buf) out.push({t: buf, k: 0});
  return out;
}
function fontOf(o, small){ const fs = (o.size || 11) * (small ? 0.72 : 1); return `${o.bold ? '600 ' : ''}${fs}px ${FONT}`; }
function lineW(c, sg, o){ let w = 0; for (const g of sg){ c.font = fontOf(o, g.k); w += c.measureText(g.t).width; } return w; }
function text(c, s, x, y, o = {}){
  if (s == null || s === '') return 0;
  c.save(); c.fillStyle = o.color || INK; c.textAlign = 'left'; c.textBaseline = o.base || 'middle';
  if (o.rot){ c.translate(x, y); c.rotate(o.rot); x = 0; y = 0; }
  const fs = o.size || 11, lines = String(s).split('\n'), lh = fs * 1.25;
  const y0 = o.base === 'bottom' ? y - (lines.length - 1) * lh : y;
  lines.forEach((l, i) => {
    const sg = segs(l), w = lineW(c, sg, o); let px = o.align === 'right' ? x - w : o.align === 'left' ? x : x - w / 2;
    for (const g of sg){ c.font = fontOf(o, g.k); c.fillText(g.t, px, y0 + i * lh + (g.k > 0 ? -fs * 0.38 : g.k < 0 ? fs * 0.22 : 0)); px += c.measureText(g.t).width; }
  });
  c.restore();
  return lines.length * lh;
}
function measure(c, s, fs){ c.save(); const o = {size: fs}; const w = Math.max(0, ...String(s).split('\n').map(l => lineW(c, segs(l), o))); c.restore(); return w; }

/* ---------- 2-D axes ---------- */
function axesRect(ax, W, H, top){
  let x = 0, y = top, w = W, h = H - top;
  if (ax.pos){ const {m, n, p} = ax.pos, cw = w / n, ch = h / m; const rows = p.map(q => Math.floor((q - 1) / n)), cols = p.map(q => (q - 1) % n); const r0 = Math.min(...rows), r1 = Math.max(...rows), c0 = Math.min(...cols), c1 = Math.max(...cols); x = c0 * cw; y = top + r0 * ch; w = (c1 - c0 + 1) * cw; h = (r1 - r0 + 1) * ch; }
  return {x, y, w, h};
}
function legendItems(ax){
  const items = [];
  for (const s of ax.series){
    if (['line', 'scatter', 'stem', 'errorbar', 'area', 'patch', 'hist', 'contour', 'surf'].includes(s.type)) items.push({s, color: s.color || [0, 0.447, 0.741]});
    else if (s.type === 'bar') s.colors.forEach((col, k) => items.push({s, color: col, k}));
  }
  const L = ax.legend; if (!L && !items.some(i => i.s.name && /\S/.test(i.s.name) && !/^sys\d*$/.test(i.s.name))) return null;
  if (!L) return null;
  return items.map((it, k) => ({...it, label: L.labels ? L.labels[k] : (it.s.name || `data${k + 1}`)})).filter(it => it.label != null);
}
function draw2D(c, fig, ax, R, st){
  const lx = ax.xscale === 'log', ly = ax.yscale === 'log', pie = ax.series.some(s => s.type === 'pie');
  if (ax.polar) return drawPolar(c, fig, ax, R);
  const hasCB = ax.colorbar;
  const titleH = ax.title ? tex(ax.title).split('\n').length * 16 + 6 : 6;
  const P = {x: R.x + (ax.ylabel ? 62 : 48), y: R.y + titleH + 6, w: 0, h: 0};
  P.w = R.x + R.w - (hasCB ? 64 : 16) - P.x; P.h = R.y + R.h - (ax.xlabel ? 46 : 30) - P.y;
  if (P.w < 40 || P.h < 30) return null;
  if (pie){ drawPie(c, ax, P); text(c, ax.title, P.x + P.w / 2, R.y + 8, {bold: true, base: 'top', size: 12}); return null; }
  const b = bounds2(ax); const tight = ax.axis === 'tight' || ax.axis === 'image';
  const nx = Math.max(2, Math.round(P.w / 90)), ny = Math.max(2, Math.round(P.h / 55));
  let [x0, x1] = lx ? logRange(b.x0, b.x1) : autoRange(b.x0, b.x1, nx, tight || b.tightX);
  let [y0, y1] = ly ? logRange(b.y0, b.y1) : autoRange(b.y0, b.y1, ny, tight || b.tightY);
  if (ax.xlim){ if (ax.xlim[0] != null && isFinite(ax.xlim[0])) x0 = ax.xlim[0]; if (ax.xlim[1] != null && isFinite(ax.xlim[1])) x1 = ax.xlim[1]; }
  if (ax.ylim){ if (ax.ylim[0] != null && isFinite(ax.ylim[0])) y0 = ax.ylim[0]; if (ax.ylim[1] != null && isFinite(ax.ylim[1])) y1 = ax.ylim[1]; }
  if (!(x1 > x0)) x1 = x0 + 1; if (!(y1 > y0)) y1 = y0 + 1;
  if (ax.axis === 'equal' || ax.axis === 'image' || ax.axis === 'square'){
    if (ax.axis === 'square'){ const s = Math.min(P.w, P.h); P.x += (P.w - s) / 2; P.w = P.h = s; }
    else if (!lx && !ly){ const asp = (x1 - x0) / (y1 - y0); if (P.w / P.h > asp){ const nw = P.h * asp; P.x += (P.w - nw) / 2; P.w = nw; } else { const nh = P.w / asp; P.y += (P.h - nh) / 2; P.h = nh; } }
  }
  const rev = ax.ydir === 'reverse';
  const X = lx ? x => P.x + (Math.log10(x) - Math.log10(x0)) / (Math.log10(x1) - Math.log10(x0)) * P.w : x => P.x + (x - x0) / (x1 - x0) * P.w;
  const Y = ly ? y => rev ? P.y + (Math.log10(y) - Math.log10(y0)) / (Math.log10(y1) - Math.log10(y0)) * P.h : P.y + P.h - (Math.log10(y) - Math.log10(y0)) / (Math.log10(y1) - Math.log10(y0)) * P.h
    : y => rev ? P.y + (y - y0) / (y1 - y0) * P.h : P.y + P.h - (y - y0) / (y1 - y0) * P.h;
  const tx = Array.isArray(ax.xticks) && typeof ax.xticks[0] === 'number' ? ax.xticks : lx ? decades(x0, x1) : ticksFor(x0, x1, nx);
  const ty = Array.isArray(ax.yticks) && typeof ax.yticks[0] === 'number' ? ax.yticks : ly ? decades(y0, y1) : ticksFor(y0, y1, ny);
  const off = ax.axis === 'off' || ax.axis === 'equal-off';
  // grid
  if (ax.grid && !off){ c.save(); c.strokeStyle = GRID; c.lineWidth = 1; c.beginPath(); for (const t of tx){ const px = Math.round(X(t)) + 0.5; c.moveTo(px, P.y); c.lineTo(px, P.y + P.h); } for (const t of ty){ const py = Math.round(Y(t)) + 0.5; c.moveTo(P.x, py); c.lineTo(P.x + P.w, py); } c.stroke();
    if (lx || ly){ c.strokeStyle = 'rgba(38,38,38,.07)'; c.beginPath(); if (lx) for (const d of decades(x0, x1)) for (let k = 2; k < 10; k++){ const v = d * k; if (v > x0 && v < x1){ const px = Math.round(X(v)) + 0.5; c.moveTo(px, P.y); c.lineTo(px, P.y + P.h); } } if (ly) for (const d of decades(y0, y1)) for (let k = 2; k < 10; k++){ const v = d * k; if (v > y0 && v < y1){ const py = Math.round(Y(v)) + 0.5; c.moveTo(P.x, py); c.lineTo(P.x + P.w, py); } } c.stroke(); }
    c.restore(); }
  // series
  c.save(); c.beginPath(); c.rect(P.x, P.y, P.w, P.h); c.clip();
  const clim = climOf(ax);
  for (const s of ax.series) drawSeries2(c, fig, ax, s, X, Y, P, {x0, x1, y0, y1, clim, lx, ly});
  c.restore();
  if (!off){
    // box, ticks, labels
    c.save(); c.strokeStyle = INK; c.lineWidth = 1;
    c.beginPath();
    if (ax.box !== false){ c.rect(Math.round(P.x) + 0.5, Math.round(P.y) + 0.5, Math.round(P.w), Math.round(P.h)); }
    else { c.moveTo(P.x + 0.5, P.y); c.lineTo(P.x + 0.5, P.y + P.h + 0.5); c.lineTo(P.x + P.w, P.y + P.h + 0.5); }
    for (const t of tx){ const px = Math.round(X(t)) + 0.5; c.moveTo(px, P.y + P.h); c.lineTo(px, P.y + P.h - 5); if (ax.box !== false){ c.moveTo(px, P.y); c.lineTo(px, P.y + 5); } }
    for (const t of ty){ const py = Math.round(Y(t)) + 0.5; c.moveTo(P.x, py); c.lineTo(P.x + 5, py); if (ax.box !== false){ c.moveTo(P.x + P.w, py); c.lineTo(P.x + P.w - 5, py); } }
    c.stroke(); c.restore();
    const fs = ax.fs || 11;
    const xl = Array.isArray(ax.xticklabels) ? {labels: ax.xticklabels, exp: 0} : lx ? {labels: tx.map(logLabel), exp: 0} : tickLabels(tx);
    const yl = Array.isArray(ax.yticklabels) ? {labels: ax.yticklabels, exp: 0} : ly ? {labels: ty.map(logLabel), exp: 0} : tickLabels(ty);
    tx.forEach((t, k) => { if (xl.labels[k] != null) text(c, xl.labels[k], X(t), P.y + P.h + 5, {base: 'top', size: fs}); });
    ty.forEach((t, k) => { if (yl.labels[k] != null) text(c, yl.labels[k], P.x - 5, Y(t), {align: 'right', size: fs}); });
    if (xl.exp) text(c, `×10${tex('^{' + xl.exp + '}')}`, P.x + P.w, P.y + P.h + 20, {align: 'right', base: 'top', size: fs});
    if (yl.exp) text(c, `×10${tex('^{' + yl.exp + '}')}`, P.x, P.y - 3, {align: 'left', base: 'bottom', size: fs});
    if (ax.xlabel) text(c, ax.xlabel, P.x + P.w / 2, P.y + P.h + 22, {base: 'top', size: fs + 1});
    if (ax.ylabel){ const w = Math.max(...yl.labels.map(l => measure(c, l, fs))); text(c, ax.ylabel, P.x - w - 14, P.y + P.h / 2, {rot: -Math.PI / 2, base: 'bottom', size: fs + 1}); }
  }
  if (ax.title) text(c, ax.title, P.x + P.w / 2, P.y - 6, {bold: true, base: 'bottom', size: (ax.fs || 11) + 1});
  if (hasCB) colorbar(c, fig, {x: P.x + P.w + 14, y: P.y, w: 14, h: P.h}, clim);
  const items = legendItems(ax); if (items && items.length) legend(c, items, P, ax.legend.loc);
  return {P, X, Y, inv: {x: px => lx ? Math.pow(10, Math.log10(x0) + (px - P.x) / P.w * (Math.log10(x1) - Math.log10(x0))) : x0 + (px - P.x) / P.w * (x1 - x0), y: py => { const f = rev ? (py - P.y) / P.h : (P.y + P.h - py) / P.h; return ly ? Math.pow(10, Math.log10(y0) + f * (Math.log10(y1) - Math.log10(y0))) : y0 + f * (y1 - y0); }}};
}
function decades(lo, hi){ const o = []; for (let e = Math.ceil(Math.log10(lo) - 1e-9); e <= Math.floor(Math.log10(hi) + 1e-9); e++) o.push(Math.pow(10, e)); return o; }
const logLabel = v => { const e = Math.round(Math.log10(v)); return '10' + tex('^{' + e + '}'); };
function climOf(ax){
  if (ax.clim) return ax.clim;
  let lo = Infinity, hi = -Infinity;
  for (const s of ax.series){ const src = s.type === 'surf' ? (s.C || s.Z) : (s.type === 'image' ? s.C : s.type === 'contour' ? s.Z : null); if (src) for (const r of src) for (const v of r) if (isFinite(v)){ if (v < lo) lo = v; if (v > hi) hi = v; } if (s.type === 'scatter' && s.cvals) for (const v of s.cvals) if (isFinite(v)){ if (v < lo) lo = v; if (v > hi) hi = v; } }
  if (!isFinite(lo)) return [0, 1]; if (hi === lo) hi = lo + 1; return [lo, hi];
}
function colorbar(c, fig, r, clim){
  for (let i = 0; i < r.h; i++){ c.fillStyle = rgb(cmap(fig, 1 - i / r.h)); c.fillRect(r.x, r.y + i, r.w, 1.5); }
  c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h);
  const t = ticksFor(clim[0], clim[1], Math.max(2, Math.round(r.h / 50))), L = tickLabels(t);
  t.forEach((v, k) => { const y = r.y + r.h - (v - clim[0]) / (clim[1] - clim[0]) * r.h; c.beginPath(); c.moveTo(r.x + r.w, y); c.lineTo(r.x + r.w - 4, y); c.stroke(); text(c, L.labels[k], r.x + r.w + 4, y, {align: 'left', size: 10}); });
}
function legend(c, items, P, loc){
  c.save(); c.font = `11px ${FONT}`;
  const w = Math.max(...items.map(i => measure(c, i.label, 11))) + 44, h = items.length * 17 + 8;
  let x = P.x + P.w - w - 8, y = P.y + 8;
  if (/west/.test(loc || '')) x = P.x + 8; if (/south/.test(loc || '')) y = P.y + P.h - h - 8;
  if (/outside/.test(loc || '')) x = P.x + P.w - w;
  if (loc === 'north') x = P.x + (P.w - w) / 2; if (loc === 'south'){ x = P.x + (P.w - w) / 2; }
  if (loc === 'best') { /* top-right */ }
  c.fillStyle = 'rgba(255,255,255,.92)'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(38,38,38,.5)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w, h);
  items.forEach((it, k) => {
    const yy = y + 12 + k * 17, s = it.s, col = rgb(it.color);
    if (['bar', 'area', 'patch', 'hist', 'surf'].includes(s.type)){ c.fillStyle = s.type === 'surf' ? rgb(cmap(null, 0.6)) : col; c.fillRect(x + 8, yy - 5, 24, 10); c.strokeStyle = INK; c.strokeRect(x + 8.5, yy - 4.5, 23, 9); }
    else { if (s.ls !== 'none' && s.type !== 'scatter'){ c.strokeStyle = col; c.lineWidth = lwPx(s.lw); c.setLineDash(DASH[s.ls] || []); c.beginPath(); c.moveTo(x + 6, yy); c.lineTo(x + 34, yy); c.stroke(); c.setLineDash([]); } if (s.marker || s.type === 'scatter'){ c.lineWidth = 1; marker(c, s.marker || 'o', x + 20, yy, s.ms || 6, col, s.filled || s.mfc ? (Array.isArray(s.mfc) ? rgb(s.mfc) : col) : null); } }
    text(c, it.label, x + 40, yy, {align: 'left'});
  });
  c.restore();
}
function lineDash(c, s){ c.setLineDash(DASH[s.ls] || []); }
function polyline(c, xs, ys, X, Y){ c.beginPath(); let pen = false; for (let i = 0; i < xs.length; i++){ const x = X(xs[i]), y = Y(ys[i]); if (!isFinite(x) || !isFinite(y)){ pen = false; continue; } if (pen) c.lineTo(x, y); else { c.moveTo(x, y); pen = true; } } c.stroke(); }
function drawSeries2(c, fig, ax, s, X, Y, P, L){
  const col = rgb(s.color);
  switch (s.type){
    case 'line': {
      if (s.ls !== 'none'){ c.strokeStyle = col; c.lineWidth = lwPx(s.lw); c.lineJoin = 'round'; lineDash(c, s); polyline(c, s.x, s.y, X, Y); c.setLineDash([]); }
      if (s.marker){ c.lineWidth = 1; const fill = Array.isArray(s.mfc) ? rgb(s.mfc) : null; const n = s.x.length, every = n > 400 ? Math.ceil(n / 400) : 1; for (let i = 0; i < n; i += every){ const x = X(s.x[i]), y = Y(s.y[i]); if (isFinite(x) && isFinite(y)) marker(c, s.marker, x, y, s.ms || 6, Array.isArray(s.mec) ? rgb(s.mec) : col, fill); } }
      break;
    }
    case 'scatter': {
      c.lineWidth = 1;
      const clim = s.cvals ? [Math.min(...s.cvals), Math.max(...s.cvals)] : null;
      for (let i = 0; i < s.x.length; i++){
        const x = X(s.x[i]), y = Y(s.y[i]); if (!isFinite(x) || !isFinite(y)) continue;
        const sz = Array.isArray(s.size) ? s.size[i] : s.size, ccol = s.cvals ? rgb(cmap(fig, (s.cvals[i] - clim[0]) / ((clim[1] - clim[0]) || 1))) : col;
        marker(c, s.marker || 'o', x, y, Math.sqrt(sz) * 1.15, ccol, s.filled ? ccol : null);
      }
      break;
    }
    case 'stem': { c.strokeStyle = col; c.lineWidth = lwPx(s.lw); const y0 = Y(L.ly ? L.y0 : 0); for (let i = 0; i < s.x.length; i++){ const x = X(s.x[i]), y = Y(s.y[i]); if (!isFinite(x) || !isFinite(y)) continue; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y); c.stroke(); } c.lineWidth = 1; for (let i = 0; i < s.x.length; i++) marker(c, s.marker || 'o', X(s.x[i]), Y(s.y[i]), s.ms || 6, col, s.filled ? col : null); c.beginPath(); c.strokeStyle = INK; c.moveTo(P.x, y0); c.lineTo(P.x + P.w, y0); c.stroke(); break; }
    case 'errorbar': { c.strokeStyle = col; c.lineWidth = lwPx(s.lw); if (s.ls !== 'none') polyline(c, s.x, s.y, X, Y); c.beginPath(); for (let i = 0; i < s.x.length; i++){ const x = X(s.x[i]), a = Y(s.y[i] - s.lo[i]), b2 = Y(s.y[i] + s.hi[i]); c.moveTo(x, a); c.lineTo(x, b2); c.moveTo(x - 4, a); c.lineTo(x + 4, a); c.moveTo(x - 4, b2); c.lineTo(x + 4, b2); } c.stroke(); if (s.marker) for (let i = 0; i < s.x.length; i++) marker(c, s.marker, X(s.x[i]), Y(s.y[i]), s.ms || 6, col, null); break; }
    case 'area': { c.beginPath(); s.x.forEach((x, i) => { const px = X(x), py = Y(s.y[i]); if (i) c.lineTo(px, py); else c.moveTo(px, py); }); for (let i = s.x.length - 1; i >= 0; i--) c.lineTo(X(s.x[i]), Y(s.base[i])); c.closePath(); c.fillStyle = rgb(s.color, s.alpha == null ? 1 : s.alpha); c.fill(); c.strokeStyle = INK; c.lineWidth = 1; c.stroke(); break; }
    case 'patch': { c.beginPath(); s.x.forEach((x, i) => { if (i) c.lineTo(X(x), Y(s.y[i])); else c.moveTo(X(x), Y(s.y[i])); }); c.closePath(); c.fillStyle = rgb(s.color, s.alpha == null ? 1 : s.alpha); c.fill(); if (s.ec && Array.isArray(s.ec)){ c.strokeStyle = rgb(s.ec); c.lineWidth = 1; c.stroke(); } break; }
    case 'bar': {
      const xs = s.x, n = s.y[0] ? s.y[0].length : 1, dx = xs.length > 1 ? Math.min(...xs.slice(1).map((v, k) => v - xs[k])) : 1;
      const gw = s.width * dx * (n > 1 && !s.stacked ? 0.9 : 1), bw = s.stacked || n === 1 ? s.width * dx : gw / n;
      c.lineWidth = 1; c.strokeStyle = INK;
      xs.forEach((x, i) => {
        let pos = 0, neg = 0;
        s.y[i].forEach((v, k) => {
          let a, b2, cpos;
          if (s.stacked){ if (v >= 0){ a = pos; b2 = pos + v; pos = b2; } else { a = neg; b2 = neg + v; neg = b2; } cpos = x; }
          else { a = 0; b2 = v; cpos = n === 1 ? x : x - gw / 2 + bw * (k + 0.5); }
          c.fillStyle = rgb(s.colors[k] || s.colors[0]);
          if (s.horiz){ const y1 = Y(cpos - bw / 2), y2 = Y(cpos + bw / 2), x1 = X(a), x2 = X(b2); c.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); c.strokeRect(Math.min(x1, x2) + 0.5, Math.min(y1, y2) + 0.5, Math.abs(x2 - x1), Math.abs(y2 - y1)); }
          else { const x1 = X(cpos - bw / 2), x2 = X(cpos + bw / 2), y1 = Y(a), y2 = Y(b2); c.fillRect(x1, Math.min(y1, y2), x2 - x1, Math.abs(y2 - y1)); c.strokeRect(x1 + 0.5, Math.min(y1, y2) + 0.5, x2 - x1, Math.abs(y2 - y1)); }
        });
      });
      break;
    }
    case 'hist': { c.fillStyle = rgb(s.color, s.alpha == null ? 0.6 : s.alpha); c.strokeStyle = INK; c.lineWidth = 1; for (let k = 0; k < s.counts.length; k++){ const x1 = X(s.edges[k]), x2 = X(s.edges[k + 1]), y1 = Y(L.ly ? L.y0 : 0), y2 = Y(s.counts[k]); if (s.counts[k] === 0) continue; c.fillRect(x1, y2, x2 - x1, y1 - y2); c.strokeRect(x1 + 0.5, y2 + 0.5, x2 - x1, y1 - y2); } break; }
    case 'quiver': {
      let mx = 0; for (let i = 0; i < s.u.length; i++) mx = Math.max(mx, Math.hypot(s.u[i], s.v[i]));
      const n = s.x.length, xr = L.x1 - L.x0, yr = L.y1 - L.y0, spacing = Math.sqrt(xr * yr / Math.max(1, n)) * 0.9, k = mx ? spacing / mx * (s.scale || 1) : 1;
      c.strokeStyle = col; c.lineWidth = lwPx(s.lw); c.beginPath();
      for (let i = 0; i < n; i++){ const x = X(s.x[i]), y = Y(s.y[i]), x2 = X(s.x[i] + s.u[i] * k), y2 = Y(s.y[i] + s.v[i] * k); c.moveTo(x, y); c.lineTo(x2, y2); const a = Math.atan2(y2 - y, x2 - x), h = Math.min(8, Math.hypot(x2 - x, y2 - y) * 0.3); c.moveTo(x2, y2); c.lineTo(x2 - h * Math.cos(a - 0.4), y2 - h * Math.sin(a - 0.4)); c.moveTo(x2, y2); c.lineTo(x2 - h * Math.cos(a + 0.4), y2 - h * Math.sin(a + 0.4)); }
      c.stroke(); break;
    }
    case 'refline': { c.strokeStyle = rgb(s.color); c.lineWidth = lwPx(s.lw); lineDash(c, s); c.beginPath(); if (s.axis === 'x'){ const x = X(s.v); c.moveTo(x, P.y); c.lineTo(x, P.y + P.h); } else { const y = Y(s.v); c.moveTo(P.x, y); c.lineTo(P.x + P.w, y); } c.stroke(); c.setLineDash([]); if (s.label) text(c, s.label, s.axis === 'x' ? X(s.v) + 4 : P.x + P.w - 4, s.axis === 'x' ? P.y + 10 : Y(s.v) - 8, {align: s.axis === 'x' ? 'left' : 'right', size: 10}); break; }
    case 'text': text(c, s.s, X(s.x), Y(s.y), {align: s.ha || 'left', color: rgb(s.color), size: s.fs || 10}); break;
    case 'image': {
      const C = s.C, r = C.length, cl = C[0].length, clim = L.clim;
      const xs = cl > 1 ? (s.x[1] - s.x[0]) / (cl - 1) : 1, ys = r > 1 ? (s.y[1] - s.y[0]) / (r - 1) : 1;
      for (let i = 0; i < r; i++) for (let j = 0; j < cl; j++){ const v = C[i][j]; c.fillStyle = isFinite(v) ? rgb(cmap(fig, (v - clim[0]) / (clim[1] - clim[0]))) : '#fff'; const xa = X(s.x[0] + (j - 0.5) * xs), xb = X(s.x[0] + (j + 0.5) * xs), ya = Y(s.y[0] + (i - 0.5) * ys), yb = Y(s.y[0] + (i + 0.5) * ys); c.fillRect(Math.min(xa, xb), Math.min(ya, yb), Math.abs(xb - xa) + 0.6, Math.abs(yb - ya) + 0.6); }
      break;
    }
    case 'surf': { // seen from above (pcolor, view(2))
      const {X: GX, Y: GY, Z} = s, C = s.C || Z, clim = L.clim;
      for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < Z[0].length - 1; j++){
        const v = C[i][j]; if (!isFinite(v)) continue;
        c.beginPath(); c.moveTo(X(GX[i][j]), Y(GY[i][j])); c.lineTo(X(GX[i][j + 1]), Y(GY[i][j + 1])); c.lineTo(X(GX[i + 1][j + 1]), Y(GY[i + 1][j + 1])); c.lineTo(X(GX[i + 1][j]), Y(GY[i + 1][j])); c.closePath();
        c.fillStyle = s.mode === 'mesh' ? '#fff' : rgb(cmap(fig, (v - clim[0]) / (clim[1] - clim[0]))); c.fill();
        if (s.ec !== 'none'){ c.strokeStyle = s.mode === 'mesh' ? rgb(cmap(fig, (v - clim[0]) / (clim[1] - clim[0]))) : 'rgba(0,0,0,.55)'; c.lineWidth = 0.6; c.stroke(); }
      }
      break;
    }
    case 'contour': drawContour2(c, fig, s, X, Y, P, L); break;
  }
}
function contourLevels(s, clim){
  if (s.levels && s.levels.length) return s.levels;
  const n = s.nlev || 0; if (n) return Array.from({length: n}, (_, k) => clim[0] + (clim[1] - clim[0]) * (k + 1) / (n + 1));
  return ticksFor(clim[0], clim[1], 9).filter(v => v > clim[0] && v < clim[1]);
}
function contourSegs(GX, GY, Z, lev, f){
  for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < Z[0].length - 1; j++){
    const v = [Z[i][j], Z[i][j + 1], Z[i + 1][j + 1], Z[i + 1][j]]; if (v.some(q => !isFinite(q))) continue;
    const P = [[GX[i][j], GY[i][j]], [GX[i][j + 1], GY[i][j + 1]], [GX[i + 1][j + 1], GY[i + 1][j + 1]], [GX[i + 1][j], GY[i + 1][j]]];
    const pts = [];
    for (let e = 0; e < 4; e++){ const a = v[e], b = v[(e + 1) % 4]; if ((a < lev) !== (b < lev)){ const t = (lev - a) / (b - a), p = P[e], q = P[(e + 1) % 4]; pts.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); } }
    if (pts.length === 2) f(pts[0], pts[1]); else if (pts.length === 4){ f(pts[0], pts[1]); f(pts[2], pts[3]); }
  }
}
function drawContour2(c, fig, s, X, Y, P, L){
  const {X: GX, Y: GY, Z} = s; const zl = [Infinity, -Infinity]; for (const r of Z) for (const v of r) if (isFinite(v)){ zl[0] = Math.min(zl[0], v); zl[1] = Math.max(zl[1], v); }
  const levels = contourLevels(s, zl[1] > zl[0] ? zl : [zl[0] - 1, zl[0] + 1]);
  if (s.filled){
    const bands = [zl[0]].concat(levels).concat([zl[1]]);
    const rect = GX[0].length > 1 && GX.every(r => r[0] === GX[0][0]) && GY.every((r, i) => r.every(v => v === GY[i][0]));
    if (rect){ // per-pixel bilinear sampling gives smooth bands
      const xs = GX[0], ys = GY.map(r => r[0]), step = 2;
      for (let py = P.y; py < P.y + P.h; py += step) for (let px = P.x; px < P.x + P.w; px += step){
        const x = L.lx ? 0 : L.x0 + (px - P.x) / P.w * (L.x1 - L.x0), y = L.y1 - (py - P.y) / P.h * (L.y1 - L.y0);
        const j = seek(xs, x), i = seek(ys, y); if (i < 0 || j < 0) continue;
        const tx = (x - xs[j]) / (xs[j + 1] - xs[j]), ty = (y - ys[i]) / (ys[i + 1] - ys[i]);
        const v = (1 - tx) * (1 - ty) * Z[i][j] + tx * (1 - ty) * Z[i][j + 1] + (1 - tx) * ty * Z[i + 1][j] + tx * ty * Z[i + 1][j + 1];
        if (!isFinite(v)) continue; let k = 0; while (k < levels.length && v >= levels[k]) k++;
        const lo = bands[k], hi = bands[k + 1]; c.fillStyle = rgb(cmap(fig, levels.length ? k / levels.length : 0.5)); c.fillRect(px, py, step, step);
      }
    }
  }
  c.lineWidth = lwPx(s.lw);
  levels.forEach((lev, k) => {
    c.strokeStyle = s.filled ? 'rgba(0,0,0,.7)' : (s.color ? rgb(s.color) : rgb(cmap(fig, levels.length > 1 ? k / (levels.length - 1) : 0.5)));
    c.beginPath(); contourSegs(GX, GY, Z, lev, (a, b) => { c.moveTo(X(a[0]), Y(a[1])); c.lineTo(X(b[0]), Y(b[1])); }); c.stroke();
  });
}
function seek(v, x){ const n = v.length; if (v[n - 1] < v[0]){ /* descending */ for (let k = 0; k < n - 1; k++) if (x <= v[k] && x >= v[k + 1]) return k; return -1; } if (x < v[0] || x > v[n - 1]) return -1; let lo = 0, hi = n - 1; while (hi - lo > 1){ const m = (lo + hi) >> 1; if (x >= v[m]) lo = m; else hi = m; } return lo; }
function drawPie(c, ax, P){
  const s = ax.series.find(q => q.type === 'pie'), cx = P.x + P.w / 2, cy = P.y + P.h / 2, r = Math.min(P.w, P.h) / 2 - 24;
  let a = -Math.PI / 2; const tot = s.vals.reduce((p, q) => p + q, 0) || 1; const full = tot < 1 ? tot : 1;
  s.vals.forEach((v, k) => { const da = -2 * Math.PI * v / (tot < 1 ? 1 : tot); c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, a, a + da, true); c.closePath(); c.fillStyle = rgb(s.colors[k]); c.fill(); c.strokeStyle = INK; c.lineWidth = 1; c.stroke(); const m = a + da / 2; text(c, s.labels[k] || '', cx + (r + 14) * Math.cos(m), cy + (r + 14) * Math.sin(m), {align: Math.cos(m) > 0.1 ? 'left' : Math.cos(m) < -0.1 ? 'right' : 'center'}); a += da; });
}
function drawPolar(c, fig, ax, R){
  const titleH = ax.title ? 22 : 6, cx = R.x + R.w / 2, cy = R.y + titleH + (R.h - titleH) / 2, rad = Math.min(R.w, R.h - titleH) / 2 - 26;
  let rmax = 0; for (const s of ax.series) if (s.y) for (const v of s.y) if (isFinite(v)) rmax = Math.max(rmax, Math.abs(v));
  const rt = ticksFor(0, rmax || 1, 4); const rm = ax.ylim && ax.ylim[1] ? ax.ylim[1] : (rt.length ? Math.max(rt[rt.length - 1], rmax) : 1);
  const P = (th, r) => [cx + r / rm * rad * Math.cos(th), cy - r / rm * rad * Math.sin(th)];
  c.save(); c.strokeStyle = GRID; c.lineWidth = 1;
  for (const t of rt){ if (t <= 0) continue; c.beginPath(); c.arc(cx, cy, t / rm * rad, 0, 2 * Math.PI); c.stroke(); text(c, tickLabels(rt).labels[rt.indexOf(t)], cx + 3, cy - t / rm * rad - 7, {align: 'left', size: 10}); }
  for (let d = 0; d < 360; d += 30){ const a = d * Math.PI / 180; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + rad * Math.cos(a), cy - rad * Math.sin(a)); c.stroke(); text(c, d + '°', cx + (rad + 14) * Math.cos(a), cy - (rad + 14) * Math.sin(a), {size: 10}); }
  c.strokeStyle = INK; c.beginPath(); c.arc(cx, cy, rad, 0, 2 * Math.PI); c.stroke(); c.restore();
  for (const s of ax.series){ if (s.type !== 'line') continue; c.strokeStyle = rgb(s.color); c.lineWidth = lwPx(s.lw); lineDash(c, s); c.beginPath(); let pen = false; for (let i = 0; i < s.x.length; i++){ const [x, y] = P(s.x[i], s.y[i]); if (!isFinite(x) || !isFinite(y)){ pen = false; continue; } if (pen) c.lineTo(x, y); else { c.moveTo(x, y); pen = true; } } c.stroke(); c.setLineDash([]); if (s.marker) for (let i = 0; i < s.x.length; i++){ const [x, y] = P(s.x[i], s.y[i]); marker(c, s.marker, x, y, s.ms || 6, rgb(s.color), null); } }
  if (ax.title) text(c, ax.title, cx, R.y + 8, {bold: true, base: 'top', size: 12});
  return null;
}

/* ---------- 3-D axes ---------- */
function is3D(ax){ return !!ax.view && !(ax.view[0] === 0 && ax.view[1] === 90) && !ax.polar; }
function viewMtx(az, el){ const a = az * Math.PI / 180, e = el * Math.PI / 180; return [[Math.cos(a), Math.sin(a), 0], [-Math.sin(e) * Math.sin(a), Math.sin(e) * Math.cos(a), Math.cos(e)], [Math.cos(e) * Math.sin(a), -Math.cos(e) * Math.cos(a), Math.sin(e)]]; }
function draw3D(c, fig, ax, R){
  const b = {x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity};
  const add = (x, y, z) => { if (isFinite(x)){ b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); } if (isFinite(y)){ b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); } if (isFinite(z)){ b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); } };
  for (const s of ax.series){
    if (s.type === 'surf' || (s.type === 'contour')) for (let i = 0; i < s.Z.length; i++) for (let j = 0; j < s.Z[0].length; j++) add(s.X[i][j], s.Y[i][j], s.type === 'surf' || s.in3d ? s.Z[i][j] : NaN);
    else if (s.x && Array.isArray(s.x)) for (let i = 0; i < s.x.length; i++) add(s.x[i], s.y[i], s.z ? s.z[i] : 0);
  }
  const titleH = ax.title ? tex(ax.title).split('\n').length * 16 + 8 : 6;
  const P = {x: R.x + 30, y: R.y + titleH, w: R.w - 60 - (ax.colorbar ? 60 : 0), h: R.h - titleH - 30};
  if (P.w < 40 || P.h < 40) return null;
  const tight = ax.axis === 'tight';
  let [x0, x1] = autoRange(b.x0, b.x1, 5, tight), [y0, y1] = autoRange(b.y0, b.y1, 5, tight), [z0, z1] = autoRange(b.z0, b.z1, 5, tight);
  if (ax.xlim) [x0, x1] = [ax.xlim[0] ?? x0, ax.xlim[1] ?? x1]; if (ax.ylim) [y0, y1] = [ax.ylim[0] ?? y0, ax.ylim[1] ?? y1]; if (ax.zlim) [z0, z1] = [ax.zlim[0] ?? z0, ax.zlim[1] ?? z1];
  let sx = 1, sy = 1, sz = 1;
  if (ax.axis === 'equal'){ const m = Math.max(x1 - x0, y1 - y0, z1 - z0); sx = (x1 - x0) / m; sy = (y1 - y0) / m; sz = (z1 - z0) / m; }
  const T = viewMtx(ax.view[0], ax.view[1]);
  const nrm = (x, y, z) => [((x - x0) / (x1 - x0) * 2 - 1) * sx, ((y - y0) / (y1 - y0) * 2 - 1) * sy, ((z - z0) / (z1 - z0) * 2 - 1) * sz * 0.8];
  const proj = (u, v, w) => [T[0][0] * u + T[0][1] * v + T[0][2] * w, T[1][0] * u + T[1][1] * v + T[1][2] * w, T[2][0] * u + T[2][1] * v + T[2][2] * w];
  // fit the projected box into the plot area
  const corners = []; for (const u of [-sx, sx]) for (const v of [-sy, sy]) for (const w of [-sz * 0.8, sz * 0.8]) corners.push(proj(u, v, w));
  const px0 = Math.min(...corners.map(p => p[0])), px1 = Math.max(...corners.map(p => p[0])), py0 = Math.min(...corners.map(p => p[1])), py1 = Math.max(...corners.map(p => p[1]));
  const k = Math.min(P.w / (px1 - px0), P.h / (py1 - py0)) * 0.86, cxp = P.x + P.w / 2, cyp = P.y + P.h / 2, mx = (px0 + px1) / 2, my = (py0 + py1) / 2;
  const S = q => [cxp + (q[0] - mx) * k, cyp - (q[1] - my) * k, q[2]];
  const W = (x, y, z) => S(proj(...nrm(x, y, z)));
  const WN = (u, v, w) => S(proj(u, v, w));
  // back walls with grid
  const tx = ticksFor(x0, x1, 5), ty = ticksFor(y0, y1, 5), tz = ticksFor(z0, z1, 4);
  const nx = (val) => ((val - x0) / (x1 - x0) * 2 - 1) * sx, ny = (val) => ((val - y0) / (y1 - y0) * 2 - 1) * sy, nz = (val) => ((val - z0) / (z1 - z0) * 2 - 1) * sz * 0.8;
  const backX = T[2][0] > 0 ? -sx : sx, backY = T[2][1] > 0 ? -sy : sy, backZ = T[2][2] > 0 ? -sz * 0.8 : sz * 0.8;
  c.save(); c.lineWidth = 1;
  const quad = (pts, fill) => { c.beginPath(); pts.forEach((p, i) => { const q = WN(...p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); c.closePath(); if (fill){ c.fillStyle = fill; c.fill(); } };
  const zt = sz * 0.8;
  quad([[backX, -sy, -zt], [backX, sy, -zt], [backX, sy, zt], [backX, -sy, zt]], '#fff'); quad([[-sx, backY, -zt], [sx, backY, -zt], [sx, backY, zt], [-sx, backY, zt]], '#fff'); quad([[-sx, -sy, backZ], [sx, -sy, backZ], [sx, sy, backZ], [-sx, sy, backZ]], '#fff');
  if (ax.grid){
    c.strokeStyle = GRID; c.beginPath();
    const ln = (a, b2) => { const p = WN(...a), q = WN(...b2); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); };
    for (const t of tx){ const u = nx(t); ln([u, backY, -zt], [u, backY, zt]); ln([u, -sy, backZ], [u, sy, backZ]); }
    for (const t of ty){ const v = ny(t); ln([backX, v, -zt], [backX, v, zt]); ln([-sx, v, backZ], [sx, v, backZ]); }
    for (const t of tz){ const w = nz(t); ln([backX, -sy, w], [backX, sy, w]); ln([-sx, backY, w], [sx, backY, w]); }
    c.stroke();
  }
  c.strokeStyle = 'rgba(38,38,38,.6)'; c.beginPath();
  const edges = [[[backX, -sy, -zt], [backX, sy, -zt]], [[backX, -sy, zt], [backX, sy, zt]], [[-sx, backY, -zt], [sx, backY, -zt]], [[-sx, backY, zt], [sx, backY, zt]], [[backX, backY, -zt], [backX, backY, zt]], [[backX, -backY, -zt], [backX, -backY, zt]], [[-backX, backY, -zt], [-backX, backY, zt]]];
  for (const [a, b2] of edges){ const p = WN(...a), q = WN(...b2); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
  c.stroke(); c.restore();
  // surfaces: painter's algorithm
  const clim = climOf(ax), quads = [];
  for (const s of ax.series){
    if (s.type !== 'surf') continue;
    const Z = s.Z, C = s.C || Z, n = Z.length, m = Z[0].length;
    const PT = Z.map((r, i) => r.map((z, j) => W(s.X[i][j], s.Y[i][j], z)));
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++){
      const q = [PT[i][j], PT[i][j + 1], PT[i + 1][j + 1], PT[i + 1][j]]; if (q.some(p => !isFinite(p[1]))) continue;
      const cv = s.shading === 'interp' ? (C[i][j] + C[i][j + 1] + C[i + 1][j] + C[i + 1][j + 1]) / 4 : C[i][j];
      quads.push({q, d: (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4, t: (cv - clim[0]) / (clim[1] - clim[0]), s});
    }
  }
  quads.sort((a, b2) => a.d - b2.d);
  for (const Q of quads){
    const s = Q.s; c.beginPath(); c.moveTo(Q.q[0][0], Q.q[0][1]); for (let t = 1; t < 4; t++) c.lineTo(Q.q[t][0], Q.q[t][1]); c.closePath();
    const col = rgb(cmap(fig, Q.t));
    if (s.mode === 'mesh' || s.mode === 'meshc'){ c.fillStyle = '#fff'; c.fill(); c.strokeStyle = col; c.lineWidth = 1; c.stroke(); }
    else { c.fillStyle = col; c.fill(); if (s.ec !== 'none' && s.shading !== 'flat' && s.shading !== 'interp'){ c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 0.5; c.stroke(); } else { c.strokeStyle = col; c.lineWidth = 0.6; c.stroke(); } }
  }
  for (const s of ax.series){
    if (s.type === 'line'){ c.strokeStyle = rgb(s.color); c.lineWidth = lwPx(s.lw); lineDash(c, s); c.beginPath(); let pen = false; for (let i = 0; i < s.x.length; i++){ const p = W(s.x[i], s.y[i], s.z ? s.z[i] : z0); if (!isFinite(p[0]) || !isFinite(p[1])){ pen = false; continue; } if (pen) c.lineTo(p[0], p[1]); else { c.moveTo(p[0], p[1]); pen = true; } } if (s.ls !== 'none') c.stroke(); c.setLineDash([]); if (s.marker) for (let i = 0; i < s.x.length; i++){ const p = W(s.x[i], s.y[i], s.z ? s.z[i] : z0); marker(c, s.marker, p[0], p[1], s.ms || 6, rgb(s.color), null); } }
    else if (s.type === 'scatter'){ const cl = s.cvals ? [Math.min(...s.cvals), Math.max(...s.cvals)] : null; for (let i = 0; i < s.x.length; i++){ const p = W(s.x[i], s.y[i], s.z ? s.z[i] : z0); const col = s.cvals ? rgb(cmap(fig, (s.cvals[i] - cl[0]) / ((cl[1] - cl[0]) || 1))) : rgb(s.color); marker(c, 'o', p[0], p[1], Math.sqrt(Array.isArray(s.size) ? s.size[i] : s.size) * 1.15, col, s.filled ? col : null); } }
    else if (s.type === 'contour'){ const zl = [Infinity, -Infinity]; for (const r of s.Z) for (const v of r) if (isFinite(v)){ zl[0] = Math.min(zl[0], v); zl[1] = Math.max(zl[1], v); } const levels = contourLevels(s, zl); c.lineWidth = 1; levels.forEach((lev, k) => { c.strokeStyle = rgb(cmap(fig, levels.length > 1 ? k / (levels.length - 1) : 0.5)); c.beginPath(); contourSegs(s.X, s.Y, s.Z, lev, (a, b2) => { const zz = s.atBase ? z0 : lev; const p = W(a[0], a[1], zz), q = W(b2[0], b2[1], zz); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }); c.stroke(); }); }
    else if (s.type === 'text'){ const p = W(s.x, s.y, s.z != null ? s.z : z0); text(c, s.s, p[0], p[1], {align: 'left', color: rgb(s.color), size: s.fs || 10}); }
  }
  // tick labels on the front edges
  const front = (axis) => {
    if (axis === 'x'){ const yv = -backY, zv = -zt; const p0 = WN(-sx, yv, zv), p1 = WN(sx, yv, zv); return {a: p0, b: p1, val: tx, n: nx, mk: u => WN(u, yv, zv), out: [0, (yv > 0 ? 1 : -1) * 0.12, 0]}; }
    if (axis === 'y'){ const xv = -backX, zv = -zt; return {mk: v => WN(xv, v, zv), val: ty, n: ny, out: [(xv > 0 ? 1 : -1) * 0.12, 0, 0]}; }
    return null;
  };
  const LX = tickLabels(tx), LY = tickLabels(ty), LZ = tickLabels(tz);
  const xf = front('x'), yf = front('y');
  c.save(); c.setLineDash([]); c.strokeStyle = INK; c.lineWidth = 1; c.beginPath(); { const a = WN(-sx, -backY, -zt), b2 = WN(sx, -backY, -zt); c.moveTo(a[0], a[1]); c.lineTo(b2[0], b2[1]); const a2 = WN(-backX, -sy, -zt), b3 = WN(-backX, sy, -zt); c.moveTo(a2[0], a2[1]); c.lineTo(b3[0], b3[1]); } c.stroke(); c.restore();
  tx.forEach((t, i) => { const p = WN(nx(t) + xf.out[0], -backY + xf.out[1] * 1.6, -zt); text(c, LX.labels[i], p[0], p[1] + 4, {size: 10}); });
  ty.forEach((t, i) => { const p = WN(-backX + yf.out[0] * 1.6, ny(t), -zt); text(c, LY.labels[i], p[0], p[1] + 4, {size: 10}); });
  // z labels on the left-most vertical edge
  const cands = [[-sx, -sy], [-sx, sy], [sx, -sy], [sx, sy]].map(([u, v]) => ({u, v, p: WN(u, v, 0)})); cands.sort((a, b2) => a.p[0] - b2.p[0]); const zc = cands[0];
  c.save(); c.setLineDash([]); c.strokeStyle = INK; c.lineWidth = 1; c.beginPath(); { const a = WN(zc.u, zc.v, -zt), b2 = WN(zc.u, zc.v, zt); c.moveTo(a[0], a[1]); c.lineTo(b2[0], b2[1]); } c.stroke(); c.restore();
  tz.forEach((t, i) => { const p = WN(zc.u, zc.v, nz(t)); text(c, LZ.labels[i], p[0] - 6, p[1], {align: 'right', size: 10}); });
  if (ax.xlabel){ const p = WN(0, -backY * 1.35, -zt); text(c, ax.xlabel, p[0], p[1] + 12, {size: 11}); }
  if (ax.ylabel){ const p = WN(-backX * 1.35, 0, -zt); text(c, ax.ylabel, p[0], p[1] + 12, {size: 11}); }
  if (ax.zlabel){ const p = WN(zc.u, zc.v, 0); text(c, ax.zlabel, p[0] - 34, p[1], {size: 11, rot: -Math.PI / 2, base: 'bottom'}); }
  if (ax.title) text(c, ax.title, R.x + R.w / 2, R.y + 6, {bold: true, base: 'top', size: 12});
  if (ax.colorbar) colorbar(c, fig, {x: R.x + R.w - 56, y: P.y + 10, w: 14, h: P.h - 20}, clim);
  const items = legendItems(ax); if (items && items.length) legend(c, items, P, ax.legend.loc);
  return {P, three: true};
}

/* ---------- figure ---------- */
function draw(canvas, fig, cssW, cssH){
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr); canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
  const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#fff'; c.fillRect(0, 0, cssW, cssH);
  let top = 0; if (fig.sgtitle){ top = text(c, fig.sgtitle, cssW / 2, 8, {bold: true, base: 'top', size: 13}) + 10; }
  const maps = [];
  for (const ax of fig.axes){
    const R = axesRect(ax, cssW, cssH, top); R.x += 4; R.w -= 8; R.y += 2; R.h -= 4;
    const info = is3D(ax) ? draw3D(c, fig, ax, R) : draw2D(c, fig, ax, R);
    maps.push({ax, R, info});
  }
  if (!fig.axes.length){ c.fillStyle = '#999'; c.font = `12px ${FONT}`; c.textAlign = 'center'; c.fillText('Empty figure', cssW / 2, cssH / 2); }
  return maps;
}
EC.labFig = {draw, is3D, tex};
})();
