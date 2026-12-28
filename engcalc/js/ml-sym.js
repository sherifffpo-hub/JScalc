/* JScalc Lab: symbolic math for the MATLAB interpreter, built on nerdamer (vendor/nerdamer.min.js).
   sym objects hold nerdamer expressions; they print in MATLAB style (x^2 + 1, x/2, exp(x), 1/(x + 1)).
   syms, sym, diff, int, solve, simplify, expand, factor, subs, limit, taylor, laplace, ilaplace, double, vpa,
   matlabFunction, pretty, latex, sym2poly, poly2sym, symvar, and arithmetic with numbers. */
(function(root, factory){
  const node = typeof module === 'object' && module.exports;
  const M = node ? require('./ml-plot.js') : root.EC.ml;
  let NER = null;
  try { NER = node ? require('../vendor/nerdamer.min.js') : (root.nerdamer || null); } catch (e){ NER = null; }
  factory(M, NER);
  if (node) module.exports = M;
})(typeof self !== 'undefined' ? self : this, function(M, NER){
'use strict';
const {T, num, str, rowv, colv, mkcell, mkstruct, N, sv, B, OBJ, fail, numArg, isStr, arr, COLON, ratApprox, binop} = M;
const isN = v => !!v && v.k === 'num';
const need = () => { if (!NER) fail('Symbolic math needs the nerdamer library, which did not load.'); };
const mk = (r, c, e, extra) => Object.assign({k: 'obj', cls: 'sym', r, c, e}, extra || {});
const isSym = v => !!v && v.k === 'obj' && v.cls === 'sym';
function ner(s, subs){ need(); try { return subs ? NER(s, subs) : NER(s); } catch (e){ fail(`Symbolic: ${String(e.message || e).split('\n')[0]}`); } }
const nstr = (s, subs) => ner(s, subs).toString();
M.nerdamer = NER;

/* ---------- numbers to exact text ---------- */
function exactNum(x){
  if (x !== x) return 'NaN'; if (!isFinite(x)) return x > 0 ? 'Infinity' : '-Infinity';
  if (Number.isInteger(x)) return Math.abs(x) < 1e21 ? String(x) : x.toExponential();
  const [p, q] = ratApprox(x, Math.abs(x) * 1e-14); if (p / q === x && q < 1e8) return `${p}/${q}`;
  const r = x / Math.PI, [p2, q2] = ratApprox(r, Math.abs(r) * 1e-14); if (Math.abs(p2 / q2 * Math.PI - x) <= 2e-16 * Math.abs(x) && q2 < 1000 && Math.abs(p2) < 1000) return q2 === 1 ? `${p2}*pi` : `${p2}*pi/${q2}`;
  const s2 = x * x, [p3, q3] = ratApprox(s2, s2 * 1e-14); if (p3 / q3 === s2 && q3 < 1000 && p3 < 1e6) return `${x < 0 ? '-' : ''}sqrt(${p3}/${q3})`;
  return String(x);
}
function toSym(v){
  if (isSym(v)) return v;
  if (isStr(v)) return mk(1, 1, [nstr(fromMatlab(sv(v)))]);
  if (isN(v)){ const e = []; for (let k = 0; k < N(v); k++){ const re = exactNum(v.re[k]), im = v.im ? v.im[k] : 0; e.push(im ? nstr(`${re}+(${exactNum(im)})*i`) : re); } return mk(v.r, v.c, e); }
  if (v && v.k === 'obj' && OBJ[v.cls] && OBJ[v.cls].toSym) return OBJ[v.cls].toSym(v);
  fail(`Conversion to sym from ${M.className(v)} is not possible.`);
}
M.toSym = toSym; M.isSym = isSym;
// MATLAB text to nerdamer text
function fromMatlab(s){
  return s.replace(/\.\^/g, '^').replace(/\.\*/g, '*').replace(/\.\//g, '/').replace(/==/g, '=').replace(/\bexp\(/g, 'exp(').replace(/\bInf\b/g, 'Infinity').replace(/\binf\b/g, 'Infinity');
}

/* ---------- MATLAB-style printing ---------- */
function parseN(s){
  let i = 0; const tk = [];
  while (i < s.length){
    const c = s[i];
    if (/\s/.test(c)){ i++; continue; }
    if (/[0-9.]/.test(c)){ let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++; if (s[j] === 'e' && /[+\-0-9]/.test(s[j + 1] || '') && /\d/.test(s[i])){ j++; if (/[+-]/.test(s[j])) j++; while (/\d/.test(s[j] || '')) j++; } tk.push({t: 'n', v: s.slice(i, j)}); i = j; continue; }
    if (/[A-Za-z_]/.test(c)){ let j = i; while (j < s.length && /\w/.test(s[j])) j++; tk.push({t: 'id', v: s.slice(i, j)}); i = j; continue; }
    tk.push({t: 'op', v: c}); i++;
  }
  let p = 0; const peek = () => tk[p], eat = v => { if (tk[p] && tk[p].v === v){ p++; return true; } return false; };
  const expr = () => { const terms = [term()]; for (;;){ if (eat('+')) terms.push(term()); else if (eat('-')) terms.push({t: 'neg', a: term()}); else break; } return terms.length === 1 ? terms[0] : {t: 'add', terms}; };
  const term = () => { const fs = [unary()]; for (;;){ if (eat('*')) fs.push(unary()); else if (eat('/')) fs.push({t: 'pow', b: unary(), e: {t: 'n', v: '-1'}}); else break; } return fs.length === 1 ? fs[0] : {t: 'mul', fs}; };
  const unary = () => { if (eat('-')) return {t: 'neg', a: unary()}; if (eat('+')) return unary(); return pow(); };
  const pow = () => { let b = atom(); while (eat('!')) b = {t: 'call', name: 'factorial', args: [b]}; if (eat('^')){ const e = unary(); return {t: 'pow', b, e}; } return b; };
  const atom = () => {
    const t = tk[p++]; if (!t) throw new Error('end');
    if (t.t === 'n') return {t: 'n', v: t.v};
    if (t.t === 'id'){ if (eat('(')){ const args = []; if (!eat(')')){ do { args.push(expr()); } while (eat(',')); eat(')'); } return {t: 'call', name: t.v, args}; } return {t: 'id', v: t.v}; }
    if (t.v === '('){ const e = expr(); eat(')'); return e; }
    if (t.v === '['){ const els = []; if (!eat(']')){ do { els.push(expr()); } while (eat(',')); eat(']'); } return {t: 'vec', els}; }
    throw new Error('token ' + t.v);
  };
  const e = expr(); if (p < tk.length) throw new Error('trailing'); return e;
}
const isNumNode = n => n.t === 'n' || (n.t === 'neg' && isNumNode(n.a));
const hasSym = n => n.t === 'id' ? !['pi', 'e', 'i', 'Infinity'].includes(n.v) : n.t === 'n' ? false : n.t === 'neg' ? hasSym(n.a) : n.t === 'add' ? n.terms.some(hasSym) : n.t === 'mul' ? n.fs.some(hasSym) : n.t === 'pow' ? hasSym(n.b) || hasSym(n.e) : n.t === 'call' ? n.args.some(hasSym) : false;
function degOf(n){
  switch (n.t){
    case 'id': return ['pi', 'e', 'i', 'Infinity'].includes(n.v) ? 0 : 1;
    case 'neg': return degOf(n.a);
    case 'mul': return n.fs.reduce((s, f) => s + degOf(f), 0);
    case 'pow': { const e = Number(pr(n.e).replace(/[()]/g, '')); return isFinite(e) ? degOf(n.b) * e : degOf(n.b); }
    case 'add': return Math.max(...n.terms.map(degOf));
    default: return 0;
  }
}
const NAME = {cbrt: null, log10: 'log10', ln: 'log', fact: 'factorial'};
function negOf(n){ // [isNegative, positive version]
  if (n.t === 'neg') return [true, n.a];
  if (n.t === 'n' && n.v[0] === '-') return [true, {t: 'n', v: n.v.slice(1)}];
  if (n.t === 'mul'){ const [ng, f0] = negOf(n.fs[0]); if (ng) return [true, {t: 'mul', fs: [f0, ...n.fs.slice(1)]}]; }
  return [false, n];
}
function pr(n, prec = 0){ // prec: 0 sum, 1 product, 2 unary, 3 power base
  switch (n.t){
    case 'n': { const s = n.v; return s[0] === '-' && prec > 0 ? `(${s})` : s; }
    case 'id': return n.v === 'Infinity' ? 'Inf' : n.v;
    case 'vec': return `[${n.els.map(x => pr(x)).join(', ')}]`;
    case 'call': {
      if (n.name === 'cbrt') return `${pr(n.args[0], 3)}^(1/3)`;
      if (n.name === 'exp' || n.name === 'sqrt' || true) return `${NAME[n.name] || n.name}(${n.args.map(x => pr(x)).join(', ')})`;
    }
    case 'neg': {
      if (n.a.t === 'add') return pr({t: 'add', terms: n.a.terms.map(t => { const [ng, pos] = negOf(t); return ng ? pos : {t: 'neg', a: t}; })}, prec);
      if (n.a.t === 'neg') return pr(n.a.a, prec);
      const s = '-' + pr(n.a, 1); return prec >= 1 ? `(${s})` : s;
    }
    case 'add': {
      const terms = []; const flat = x => { if (x.t === 'add') x.terms.forEach(flat); else terms.push(x); }; n.terms.forEach(flat);
      const symT = terms.filter(hasSym).map((t, k) => ({t, k, d: degOf(t)}));
      symT.sort((p, q) => q.d - p.d || p.k - q.k);
      const ord = symT.map(o => o.t).concat(terms.filter(t => !hasSym(t)));
      let s = '';
      ord.forEach((t, k) => { const [ng, pos] = negOf(t); const body = pr(pos, 0.5); s += k === 0 ? (ng ? '-' : '') + body : (ng ? ' - ' : ' + ') + body; });
      return prec > 0 ? `(${s})` : s;
    }
    case 'pow': {
      if (n.b.t === 'id' && n.b.v === 'e') return `exp(${pr(n.e)})`;
      const ex = n.e;
      if (ex.t === 'n' && ex.v === '-1' || (ex.t === 'neg' && ex.a.t === 'n' && ex.a.v === '1')) return pr({t: 'mul', fs: [n]}, prec);
      const es = ex.t === 'n' && ex.v[0] !== '-' && !ex.v.includes('.') ? ex.v : ex.t === 'id' ? ex.v : `(${pr(ex)})`;
      const bs = n.b.t === 'id' || n.b.t === 'call' || (n.b.t === 'n' && n.b.v[0] !== '-' && !n.b.v.includes('/')) ? pr(n.b) : `(${pr(n.b)})`;
      return `${bs}^${es}`;
    }
    case 'mul': {
      const fs = []; const flat = x => { if (x.t === 'mul') x.fs.forEach(flat); else fs.push(x); }; n.fs.forEach(flat);
      let p = 1, q = 1, neg = false; const nums = [], dens = [];
      for (let f of fs){
        let [ng, pos] = negOf(f); if (ng){ neg = !neg; f = pos; }
        if (f.t === 'n'){ const v = Number(f.v); if (Number.isInteger(v)) p *= v; else nums.push(f); continue; }
        if (f.t === 'pow' && isNumNode(f.e) && !(f.b.t === 'id' && f.b.v === 'e')){
          const ev = Number(pr(f.e).replace(/[()]/g, ''));
          if (ev < 0){ if (f.b.t === 'n' && Number.isInteger(Number(f.b.v)) && ev === -1){ q *= Number(f.b.v); continue; } dens.push(ev === -1 ? f.b : {t: 'pow', b: f.b, e: {t: 'n', v: String(-ev)}}); continue; }
        }
        nums.push(f);
      }
      const numParts = []; if (p !== 1 || !nums.length) numParts.push(String(p)); nums.forEach(f => numParts.push(pr(f, 1)));
      const denParts = []; if (q !== 1) denParts.push(String(q)); dens.forEach(f => denParts.push(pr(f, 1)));
      let s = numParts.join('*');
      if (denParts.length){ const ns = numParts.length > 1 ? `(${s})` : s; const ds = denParts.length > 1 ? `(${denParts.join('*')})` : wrapped(denParts[0]) ? denParts[0] : /[*\/ ^]/.test(denParts[0]) && !/^\w+\^\w+$/.test(denParts[0]) ? `(${denParts[0]})` : denParts[0]; s = `${ns}/${ds}`; }
      if (neg) s = '-' + s;
      return (prec >= 2 || (neg && prec > 0.5)) ? `(${s})` : s;
    }
  }
  return '?';
}
// '(a + b)' is already one group; '(a)*(b)' is not
function wrapped(t){ if (t[0] !== '(' || t[t.length - 1] !== ')') return false; let d = 0; for (let i = 0; i < t.length; i++){ if (t[i] === '(') d++; else if (t[i] === ')' && --d === 0 && i < t.length - 1) return false; } return true; }
let pretty = function(s){ try { return pr(parseN(s)); } catch (e){ return s.replace(/\be\^/g, 'exp'); } };
M.symText = s => pretty(s);
/* unknown functions: syms y(t) makes the variable y__D0; y__D1 is diff(y(t), t), y__D1__P0 is its value at PTS[0] */
const FN = Object.create(null), PTS = [];
const ptIndex = s => { let k = PTS.indexOf(s); if (k < 0) k = PTS.push(s) - 1; return k; };
const fnText = s => s.replace(/\b([A-Za-z]\w*?)__D(\d+)(?:__P(\d+))?\b/g, (_, y, k, p) => { const t = FN[y] || 't', q = p === undefined ? null : pretty0(PTS[+p]), dy = `diff(${y}(${t})${`, ${t}`.repeat(+k)})`; return +k === 0 ? `${y}(${q === null ? t : q})` : q === null ? dy : `subs(${dy}, ${t}, ${q})`; });
const pretty0 = pretty; pretty = s => fnText(pretty0(s));
// d/dt of an expression that may hold unknown functions of t
function dt(s, t){ let o = nstr(`diff(${s},${t})`); const seen = new Set(s.match(/\b[A-Za-z]\w*?__D\d+\b/g) || []); for (const u of seen){ const m = /^(\w+?)__D(\d+)$/.exec(u); if (FN[m[1]] === t) o = nstr(`(${o})+(diff(${s},${u}))*${m[1]}__D${+m[2] + 1}`); } return o; }
const elText = v => v.e.map(s => v.rel ? s.split('=').map(x => pretty(x)).join(' == ') : pretty(s));
function symDisp(name, v){
  const t = elText(v);
  let body;
  if (v.r * v.c === 0) body = `${name ? '' : ''}Empty sym: ${v.r}-by-${v.c}`;
  else if (v.r === 1 && v.c === 1) body = t[0];
  else if (v.r === 1) body = `[${t.join(', ')}]`;
  else {
    const w = []; for (let j = 0; j < v.c; j++){ let m = 0; for (let i = 0; i < v.r; i++) m = Math.max(m, t[i + j * v.r].length); w.push(m); }
    const lines = []; for (let i = 0; i < v.r; i++){ const row = []; for (let j = 0; j < v.c; j++) row.push(t[i + j * v.r].padStart(w[j])); lines.push(v.c === 1 ? row[0] : `[${row.join(', ')}]`); }
    body = lines.join('\n');
  }
  return name ? `${name} =\n${body}\n` : body + '\n';
}

/* ---------- arithmetic ---------- */
const wrap = s => `(${s})`;
function elemwise(a, b, f){
  const r = a.r === 1 && a.c === 1 ? b.r : a.r, c = a.r === 1 && a.c === 1 ? b.c : a.c;
  if (!(a.r === b.r && a.c === b.c) && !(a.r * a.c === 1) && !(b.r * b.c === 1)) fail('Arrays have incompatible sizes for this operation.');
  const e = []; for (let k = 0; k < r * c; k++) e.push(f(a.e[a.r * a.c === 1 ? 0 : k], b.e[b.r * b.c === 1 ? 0 : k]));
  return mk(r, c, e);
}
function smul(a, b){
  if (a.r * a.c === 1 || b.r * b.c === 1) return elemwise(a, b, (x, y) => nstr(`${wrap(x)}*${wrap(y)}`));
  if (a.c !== b.r) fail('Incorrect dimensions for matrix multiplication.');
  const e = []; for (let j = 0; j < b.c; j++) for (let i = 0; i < a.r; i++){ const parts = []; for (let k = 0; k < a.c; k++) parts.push(`${wrap(a.e[i + k * a.r])}*${wrap(b.e[k + j * b.r])}`); e.push(nstr(parts.join('+'))); }
  return mk(a.r, b.c, e);
}
function sdet(a){ if (a.r !== a.c) fail('Matrix must be square.'); const n = a.r; if (n === 1) return a.e[0]; if (n === 2) return nstr(`${wrap(a.e[0])}*${wrap(a.e[3])}-${wrap(a.e[2])}*${wrap(a.e[1])}`); const parts = []; for (let j = 0; j < n; j++){ const sub = []; for (let jj = 0; jj < n; jj++) if (jj !== j) for (let i = 1; i < n; i++) sub.push(a.e[i + jj * n]); const m = mk(n - 1, n - 1, reorder(sub, n - 1)); parts.push(`${j % 2 ? '-' : ''}${wrap(a.e[j * n])}*${wrap(sdet(m))}`); } return nstr(parts.join('+')); }
function reorder(list, n){ return list; } // already column major
function sinv(a){
  if (a.r !== a.c) fail('Matrix must be square.'); const n = a.r; const d = sdet(a); if (nstr(d) === '0') fail('Matrix is singular.');
  if (n === 1) return mk(1, 1, [nstr(`1/${wrap(a.e[0])}`)]);
  const e = new Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++){ const sub = []; for (let jj = 0; jj < n; jj++) if (jj !== j) for (let ii = 0; ii < n; ii++) if (ii !== i) sub.push(a.e[ii + jj * n]); const cof = n === 2 ? sub[0] : sdet(mk(n - 1, n - 1, sub)); e[j + i * n] = nstr(`${(i + j) % 2 ? '-' : ''}${wrap(cof)}/${wrap(d)}`); try { const t = nstr(`simplify(${e[j + i * n]})`); if (t.length <= e[j + i * n].length) e[j + i * n] = t; } catch (err){} }
  return mk(n, n, e);
}
function spow(a, b){
  if (a.r * a.c === 1) return elemwise(a, b, (x, y) => nstr(`${wrap(x)}^${wrap(y)}`));
  const k = Number(b.e[0]); if (!Number.isInteger(k)) fail('Matrix powers need an integer exponent.');
  let r = mk(a.r, a.c, Array.from({length: a.r * a.c}, (_, q) => (q % a.r === Math.floor(q / a.r) ? '1' : '0'))), base = k < 0 ? sinv(a) : a;
  for (let t = 0; t < Math.abs(k); t++) r = smul(r, base); return r;
}
OBJ.sym = {
  bin(op, a, b){ const r = OBJ.sym.bin0(op, a, b), g = a && a.args || b && b.args; if (g && isSym(r)) r.args = g; return r; },
  bin0(op, a, b){
    a = toSym(a); b = toSym(b);
    switch (op){
      case '+': return elemwise(a, b, (x, y) => nstr(`${wrap(x)}+${wrap(y)}`));
      case '-': return elemwise(a, b, (x, y) => nstr(`${wrap(x)}-${wrap(y)}`));
      case '.*': return elemwise(a, b, (x, y) => nstr(`${wrap(x)}*${wrap(y)}`));
      case './': return elemwise(a, b, (x, y) => nstr(`${wrap(x)}/${wrap(y)}`));
      case '.\\': return elemwise(a, b, (x, y) => nstr(`${wrap(y)}/${wrap(x)}`));
      case '.^': return elemwise(a, b, (x, y) => nstr(`${wrap(x)}^${wrap(y)}`));
      case '*': return smul(a, b);
      case '/': return b.r * b.c === 1 ? elemwise(a, b, (x, y) => nstr(`${wrap(x)}/${wrap(y)}`)) : smul(a, sinv(b));
      case '\\': return a.r * a.c === 1 ? elemwise(a, b, (x, y) => nstr(`${wrap(y)}/${wrap(x)}`)) : smul(sinv(a), b);
      case '^': return spow(a, b);
      case '==': { const o = elemwise(a, b, (x, y) => `${x}=${y}`); o.rel = true; return o; }
      case '~=': case '<': case '>': case '<=': case '>=': {
        const d = elemwise(a, b, (x, y) => `${wrap(x)}-${wrap(y)}`), vals = d.e.map(s => symNum(s));
        if (vals.some(v => typeof v !== 'number')) fail('Unable to decide a symbolic comparison; use double() or isAlways.');
        const f = {'~=': v => v !== 0, '<': v => v < 0, '>': v => v > 0, '<=': v => v <= 0, '>=': v => v >= 0}[op];
        return T(d.r, d.c, Float64Array.from(vals.map(v => f(v) ? 1 : 0)), null, 'logical');
      }
    }
    fail(`Operator '${op}' is not supported for symbolic values.`);
  },
  un(op, a){
    if (op === '-') return mk(a.r, a.c, a.e.map(x => nstr(`-${wrap(x)}`)));
    if (op === "'" || op === ".'"){ const e = []; for (let i = 0; i < a.r; i++) for (let j = 0; j < a.c; j++) e.push(op === "'" ? nstr(`conj(${a.e[i + j * a.r]})`).replace(/^conj\((\w+)\)$/, '$1') : a.e[i + j * a.r]); return mk(a.c, a.r, e.map(s => s.replace(/conj\(([a-z]\w*)\)/g, '$1'))); }
    if (op === '~') fail('Logical not of a symbolic value is not supported.');
    return a;
  },
  disp: (name, v) => symDisp(name, v),
  short: v => v.r * v.c === 1 ? elText(v)[0] : `[${v.r}×${v.c} sym]`,
  size: v => [v.r, v.c],
  truth(v){ const vals = v.e.map(s => symNum(s)); if (v.rel) return v.e.every(s => { const [l, r] = s.split('='); const d = symNum(`(${l})-(${r})`); if (typeof d !== 'number') fail('Unable to decide a symbolic condition.'); return Math.abs(d) < 1e-12; }); if (vals.some(x => typeof x !== 'number')) fail('Conversion to logical from sym is not possible.'); return vals.every(x => x !== 0); },
  index(v, args){
    if (v.args && args.length && args.every(a => a !== COLON && (isN(a) || isSym(a)))){ // a symbolic function: f(3), y(0)
      if (args.length !== v.args.length) fail(`This symbolic function takes ${v.args.length} input${v.args.length > 1 ? 's' : ''}.`);
      const A = args.map(toSym), n = A.find(a => a.r * a.c !== 1) || A[0], one = (s, k) => { const o = {}; v.args.forEach((x, i) => { const p = A[i].e[A[i].r * A[i].c === 1 ? 0 : k]; if (p !== x) o[x] = wrap(p); }); if (!Object.keys(o).length) return s;
        const h = q => nstr(q.replace(/\b([A-Za-z]\w*?)__D(\d+)\b(?!__)/g, (m, y, d) => o[FN[y]] ? `${y}__D${d}__P${ptIndex(nstr(o[FN[y]]))}` : m), o); return v.rel ? s.split('=').map(h).join('=') : h(s); };
      const ex = v.rel ? {rel: true} : undefined; return v.r * v.c === 1 ? mk(n.r, n.c, n.e.map((_, k) => one(v.e[0], k)), ex) : mk(v.r, v.c, v.e.map(s => one(s, 0)), ex);
    }
    const tmp = T(v.r, v.c, Float64Array.from({length: v.r * v.c}, (_, k) => k));
    const ix = M.index(tmp, args); return mk(ix.r, ix.c, Array.from(ix.re, k => v.e[k]), v.rel ? {rel: true} : undefined);
  },
  assign(v, args, rhs){
    if (args.length && args.every(a => isSym(a) && a.r * a.c === 1 && /^[A-Za-z]\w*$/.test(a.e[0]))){ const q = toSym(rhs); return mk(q.r, q.c, q.e.slice(), Object.assign({args: args.map(a => a.e[0])}, q.rel ? {rel: true} : {})); }   // f(x) = x^2
    const base = v && isSym(v) ? v : v ? toSym(v) : mk(0, 0, []);
    const r = toSym(rhs);
    const ids = T(base.r, base.c, Float64Array.from({length: base.r * base.c}, (_, k) => k + 1));
    const store = base.e.slice(); const newIds = r.e.map((s, k) => { store.push(s); return store.length; });
    const res = M.assignIndex(ids, args, T(r.r, r.c, Float64Array.from(newIds)));
    return mk(res.r, res.c, Array.from(res.re, k => k ? store[k - 1] : '0'));
  },
  cat(vals, horiz){
    const ss = vals.filter(x => !(isN(x) && N(x) === 0)).map(toSym);
    if (!ss.length) return mk(0, 0, []);
    const rel = ss.every(s => s.rel) ? {rel: true} : undefined;
    if (horiz){ const r = ss[0].r; if (ss.some(s => s.r !== r)) fail('Dimensions of arrays being concatenated are not consistent.'); return mk(r, ss.reduce((t, s) => t + s.c, 0), ss.flatMap(s => s.e), rel); }
    const c = ss[0].c; if (ss.some(s => s.c !== c)) fail('Dimensions of arrays being concatenated are not consistent.');
    const R = ss.reduce((t, s) => t + s.r, 0), e = new Array(R * c); let r0 = 0;
    for (const s of ss){ for (let j = 0; j < c; j++) for (let i = 0; i < s.r; i++) e[r0 + i + j * R] = s.e[i + j * s.r]; r0 += s.r; }
    return mk(R, c, e, rel);
  },
  eq: (a, b) => a.r === b.r && a.c === b.c && a.e.every((s, k) => nstr(`(${s})-(${b.e[k]})`) === '0'),
  toNum: v => symDouble(v),
  fns: {},
};
// nerdamer leaves exact fractions as 'p/q' even in decimal output
const ratDec = t => { const m = /^\s*(-?\d+)\/(\d+)\s*$/.exec(t); return m ? String(Number(m[1]) / Number(m[2])) : t; };
function symNum(s){
  if (/^\s*-?Infinity\s*$/.test(s)) return s.trim()[0] === '-' ? -Infinity : Infinity;
  try { const t = ratDec(ner(s).evaluate().text('decimals')); const x = Number(t); if (isFinite(x) || /^-?Infinity$/.test(t)) return x; return t; } catch (e){ return s; }
}
function symDouble(v){
  const o = T(v.r, v.c); let im = null;
  v.e.forEach((s, k) => {
    let t; try { t = ratDec(ner(s).evaluate().text('decimals')); } catch (e){ fail(`Unable to convert '${pretty(s)}' to double.`); }
    let x = Number(t);
    if (!isNaN(x) || t === 'NaN'){ o.re[k] = x; return; }
    if (/^-?Infinity$/.test(t)){ o.re[k] = t[0] === '-' ? -Infinity : Infinity; return; }
    const c = M.B.str2double([str(t.replace(/\*i/g, 'i').replace(/\s/g, ''))]);
    if (isNaN(c.re[0])) fail(`Unable to convert expression containing symbolic variables into double array: ${pretty(s)}`);
    o.re[k] = c.re[0]; if (c.im){ im = im || new Float64Array(N(o)); im[k] = c.im[0]; }
  });
  o.im = im; return o;
}
M.symDouble = symDouble;
const F = OBJ.sym.fns;
const ELEM = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'sec', 'csc', 'cot', 'exp', 'log', 'sqrt', 'abs', 'sign', 'erf', 'gamma', 'floor', 'ceil', 'round', 'conj', 'real', 'imag', 'log10', 'log2', 'factorial'];
for (const fn of ELEM) F[fn] = a => { const v = toSym(a[0]); const name = fn === 'log2' ? null : fn; return mk(v.r, v.c, v.e.map(x => name ? nstr(`${name}(${x})`) : nstr(`log(${x})/log(2)`))); };
F.atan2 = a => elemwise(toSym(a[0]), toSym(a[1]), (y, x) => nstr(`atan2(${y},${x})`));
F.mod = a => elemwise(toSym(a[0]), toSym(a[1]), (x, y) => nstr(`mod(${x},${y})`));
F.power = a => OBJ.sym.bin('.^', a[0], a[1]); F.times = a => OBJ.sym.bin('.*', a[0], a[1]); F.plus = a => OBJ.sym.bin('+', a[0], a[1]); F.minus = a => OBJ.sym.bin('-', a[0], a[1]); F.mtimes = a => OBJ.sym.bin('*', a[0], a[1]); F.rdivide = a => OBJ.sym.bin('./', a[0], a[1]);
F.size = (a, nout) => { const v = a[0]; if (a.length > 1) return num(M.S(a[1]) === 1 ? v.r : M.S(a[1]) === 2 ? v.c : 1); return nout >= 2 ? [num(v.r), num(v.c)] : rowv([v.r, v.c]); };
F.numel = a => num(a[0].r * a[0].c); F.length = a => num(a[0].r * a[0].c ? Math.max(a[0].r, a[0].c) : 0); F.isempty = a => M.bool(a[0].r * a[0].c === 0);
F.isscalar = a => M.bool(a[0].r * a[0].c === 1);
F.transpose = a => OBJ.sym.un(".'", a[0]); F.ctranspose = a => OBJ.sym.un("'", a[0]);
F.reshape = a => { const v = a[0], d = a.length === 2 ? arr(a[1]) : [M.S(a[1]), M.S(a[2])]; if (d[0] * d[1] !== v.r * v.c) fail('Number of elements must not change.'); return mk(d[0], d[1], v.e.slice()); };
F.class = () => str('sym'); F.isa = a => M.bool(sv(a[1]) === 'sym'); F.isnumeric = () => M.bool(false); F.isreal = a => M.bool(!a[0].e.some(s => /\bi\b/.test(s)));
F.double = a => symDouble(a[0]); F.single = a => symDouble(a[0]);
F.char = a => str(a[0].r * a[0].c === 1 ? elText(a[0])[0] : symDisp(null, a[0]).trim()); F.string = F.char;
F.disp = (a, n, ip) => { ip.out(symDisp(null, a[0])); };
F.display = (a, n, ip) => { ip.out(symDisp('ans', a[0])); };
F.isequal = a => M.bool(OBJ.sym.eq(toSym(a[0]), toSym(a[1])));
F.sum = a => { const v = a[0]; const dim = a[1] ? M.S(a[1]) : (v.r === 1 ? 2 : 1); const r = dim === 1 ? 1 : v.r, c = dim === 1 ? v.c : 1, e = []; for (let j = 0; j < c; j++) for (let i = 0; i < r; i++){ const parts = []; if (dim === 1) for (let q = 0; q < v.r; q++) parts.push(wrap(v.e[q + j * v.r])); else for (let q = 0; q < v.c; q++) parts.push(wrap(v.e[i + q * v.r])); e.push(nstr(parts.join('+') || '0')); } return mk(r, c, e); };
F.prod = a => { const v = a[0]; return mk(1, 1, [nstr(v.e.map(wrap).join('*') || '1')]); };
F.det = a => mk(1, 1, [sdet(a[0])]); F.inv = a => sinv(a[0]);
F.trace = a => { const v = a[0]; const p = []; for (let i = 0; i < Math.min(v.r, v.c); i++) p.push(wrap(v.e[i + i * v.r])); return mk(1, 1, [nstr(p.join('+'))]); };
F.diag = a => { const v = a[0]; if (v.r === 1 || v.c === 1){ const n = v.r * v.c, e = new Array(n * n).fill('0'); for (let i = 0; i < n; i++) e[i + i * n] = v.e[i]; return mk(n, n, e); } const e = []; for (let i = 0; i < Math.min(v.r, v.c); i++) e.push(v.e[i + i * v.r]); return mk(e.length, 1, e); };
F.eig = a => { const v = a[0]; if (v.r !== v.c) fail('Matrix must be square.'); const n = v.r; const L = mk(n, n, v.e.map((s, k) => (k % n === Math.floor(k / n) ? nstr(`(${s})-lambda__`) : s))); const p = sdet(L); const roots = solveOne(p, 'lambda__'); return mk(roots.length, 1, roots); };
F.subs = (a, nout, ip, sc) => {
  const f = toSym(a[0]);
  if (a.length === 1){ // substitute workspace values
    const vars = symvars(f), subs = {}; for (const x of vars){ const v = ip.lookVar(sc || ip.base, x); if (v && !isSym(v) && isN(v) && N(v) === 1) subs[x] = exactNum(v.re[0]); else if (v && isSym(v) && v.r * v.c === 1 && v.e[0] !== x) subs[x] = v.e[0]; } return mk(f.r, f.c, f.e.map(s => nstr(s, subs)));
  }
  let olds = a[1], news = a[2];
  const oldList = olds.k === 'cell' ? olds.v.map(x => toSym(x).e[0]) : toSym(olds).e;
  const newVals = news.k === 'cell' ? news.v.map(toSym) : (oldList.length > 1 ? toSym(news).e.map(s => mk(1, 1, [s])) : [toSym(news)]);
  if (newVals.length === 1 && newVals[0].r * newVals[0].c > 1 && f.r * f.c === 1){ // vector of values: one result each
    const nv = newVals[0]; return mk(nv.r, nv.c, nv.e.map(s => nstr(f.e[0], {[oldList[0]]: s})));
  }
  const subs = {}; oldList.forEach((o, k) => { const m = /^(\w+?)__D0$/.exec(o); subs[o] = newVals[k].e[0]; if (m && FN[m[1]]) for (let j = 1, q = subs[o]; j < 12; j++){ q = dt(q, FN[m[1]]); subs[`${m[1]}__D${j}`] = q; } });
  if (f.rel) return mk(f.r, f.c, f.e.map(s => s.split('=').map(x => nstr(x, subs)).join('=')), {rel: true});
  return mk(f.r, f.c, f.e.map(s => { // nerdamer substitutes variables only: replace other expressions as text
    const simple = {}; let t = s; for (const [o, n] of Object.entries(subs)){ if (/^[A-Za-z]\w*$/.test(o)) simple[o] = n; else t = t.split(o).join(wrap(n)); } return nstr(t, Object.keys(simple).length ? simple : undefined);
  }));
};
function symvars(v){ const set = new Set(); for (const s of v.e){ try { for (const x of ner(s.replace(/=/g, '-')).variables()){ const m = /^(\w+?)__D\d+(__P\d+)?$/.exec(x); if (!m) set.add(x); else if (!m[2] && FN[m[1]]) set.add(FN[m[1]]); } } catch (e){} } return [...set].filter(x => !['e', 'pi', 'i'].includes(x)).sort(); }
function defaultVar(v){ const vs = symvars(v); if (!vs.length) return 'x'; if (vs.includes('x')) return 'x'; const d = s => Math.abs(s.charCodeAt(0) - 120) + (s.charCodeAt(0) > 120 ? 0 : 0.5) + s.length / 100; return vs.slice().sort((p, q) => d(p) - d(q))[0]; }
const varArg = (x, f) => x ? (isSym(x) ? x.e[0] : sv(x)) : defaultVar(f);
F.symvar = a => { const vs = symvars(toSym(a[0])); let list = vs; if (a[1]){ const n = M.S(a[1]); list = vs.slice().sort((p, q) => Math.abs(p.charCodeAt(0) - 120) - Math.abs(q.charCodeAt(0) - 120)).slice(0, n); } return mk(1, list.length, list); };
F.diff = a => {
  const f = toSym(a[0]); let x = null, n = 1;
  for (const v of a.slice(1)){ if (isSym(v) || isStr(v)) x = varArg(v); else n = M.S(v); }
  x = x || (f.args ? f.args[0] : defaultVar(f)); const xs = a.slice(1).filter(v => isSym(v) || isStr(v)).map(v => varArg(v)), q = xs.length > 1 ? xs : Array(n).fill(x);
  return mk(f.r, f.c, f.e.map(s => q.reduce((t, z) => dt(t, z), s)), f.args ? {args: f.args} : undefined);
};
F.int = (a, nout, ip) => {
  const f = toSym(a[0]); let x = null, rest = a.slice(1);
  if (rest.length === 1 || rest.length === 3){ x = varArg(rest[0]); rest = rest.slice(1); } else x = defaultVar(f);
  return mk(f.r, f.c, f.e.map(s => {
    const F0 = nstr(`integrate(${s},${x})`);
    if (!rest.length) return F0;
    const lo = toSym(rest[0]).e[0], hi = toSym(rest[1]).e[0];
    const atB = (b) => /Infinity/.test(b) ? nstr(`limit(${F0},${x},${b})`) : nstr(F0, {[x]: b});
    if (/integrate/.test(F0) || /limit/.test(atB(lo) + atB(hi))){ // fall back to a numeric value
      const lv = symNum(lo), hv = symNum(hi); if (typeof lv !== 'number' || typeof hv !== 'number') return `integrate(${s},${x})`;
      const fh = matlabFn(s, [x]); const q = M.integrate(ip, fh, lv, hv, {abstol: 1e-12, reltol: 1e-12}); return String(q[0]);
    }
    return nstr(`(${atB(hi)})-(${atB(lo)})`);
  }));
};
function solveOne(expr, x){
  const r = ner(expr).toString(); let sol;
  try { sol = NER.solve(r.includes('=') ? r : r, x); } catch (e){ fail(`Symbolic: unable to solve: ${String(e.message || e).split('\n')[0]}`); }
  const els = sol.elements || (sol.symbol && sol.symbol.elements) || [];
  const out = els.map(e => nstr(e.toString())).filter(s => !/_n/.test(s));
  const vals = out.map(s => { const x = symNum(s); return typeof x === 'number' ? x : NaN; });
  if (vals.every(x => !isNaN(x))) return out.map((s, k) => [s, vals[k]]).sort((p, q) => p[1] - q[1]).map(p => p[0]);
  return out;
}
F.solve = (a, nout) => {
  const eqs = [], vars = [];
  for (const v of a){
    if (isStr(v) && !/[=]/.test(sv(v)) && /^[A-Za-z]\w*$/.test(sv(v)) && eqs.length){ vars.push(sv(v)); continue; }
    if (isStr(v) && /^(Real|ReturnConditions|IgnoreAnalyticConstraints|PrincipalValue|MaxDegree)$/i.test(sv(v))) break;
    const s = toSym(v);
    if (eqs.length && !s.rel && s.e.every(t => /^[A-Za-z]\w*$/.test(t))){ vars.push(...s.e); continue; }
    for (const t of s.e) eqs.push(s.rel ? t : `${t}=0`);
  }
  if (!eqs.length) fail('solve needs an equation.');
  if (!vars.length){ const all = symvars(mk(1, eqs.length, eqs)); if (eqs.length === 1) vars.push(defaultVar(mk(1, 1, [eqs[0].replace('=', '-')]))); else vars.push(...all.slice(0, eqs.length)); }
  if (eqs.length === 1 && vars.length === 1){ const sols = solveOne(eqs[0], vars[0]); return mk(sols.length, 1, sols); }
  let res; try { res = NER.solveEquations(eqs, vars); } catch (e){ fail(`Symbolic: unable to solve the system: ${String(e.message || e).split('\n')[0]}`); }
  const dicts = res.elements ? res.elements : [res];
  const sols = vars.map(v => dicts.map(d => { const val = d.get ? d.get(v) : d[v]; return val == null ? null : nstr(val.toString()); }).filter(x => x != null));
  if (nout <= 1){ const o = {}; vars.forEach((v, k) => { o[v] = mk(sols[k].length, 1, sols[k]); }); return mkstruct(o); }
  return vars.map((v, k) => mk(sols[k].length, 1, sols[k]));
};
F.vpasolve = (a, nout, ip) => { const r = F.solve(a, nout, ip); const conv = v => isSym(v) ? mk(v.r, v.c, v.e.map(s => String(symNum(s)))) : v; return Array.isArray(r) ? r.map(conv) : r.k === 'struct' ? (r.keys.forEach(k => r.v[0].set(k, conv(r.v[0].get(k)))), r) : conv(r); };
F.simplify = a => { const f = toSym(a[0]); return mk(f.r, f.c, f.e.map(s => { let best = nstr(s); for (const t of [`simplify(${s})`, `simplify(expand(${s}))`, `factor(${s})`]){ try { const u = nstr(t); if (u.length < best.length) best = u; } catch (e){} } return best; })); };
F.simplifyFraction = F.simplify;
F.expand = a => { const f = toSym(a[0]); return mk(f.r, f.c, f.e.map(s => nstr(`expand(${s})`))); };
F.collect = a => F.expand(a);
F.factor = a => { const f = toSym(a[0]); if (f.r * f.c === 1 && /^\d+$/.test(f.e[0])){ const n = M.B.factor([num(Number(f.e[0]))]); return toSym(n); } if (f.r * f.c !== 1) return mk(f.r, f.c, f.e.map(s => nstr(`factor(${s})`)));
  const parts = topFactors(nstr(`factor(${f.e[0]})`));
  const isC = t => /^-?[\d.]+$/.test(t), deg = t => Math.max(/[A-Za-z]/.test(t) ? 1 : 0, ...(t.match(/\^(\d+)/g) || []).map(q => +q.slice(1)));
  const c0 = t => { try { const v = symvars(mk(1, 1, [t])), sub = {}; v.forEach(x => { sub[x] = '0'; }); const x = symNum(nstr(t, sub)); return typeof x === 'number' ? x : 0; } catch (e){ return 0; } };
  const cs = parts.filter(isC), rest = parts.filter(t => !isC(t)).map((t, i) => [t, deg(t), c0(t), i]).sort((p, q) => p[1] - q[1] || p[2] - q[2] || p[3] - q[3]).map(p => p[0]);
  const k = cs.reduce((p, t) => p * Number(t), 1), out = (k !== 1 || !rest.length ? [String(k)] : []).concat(rest);
  return mk(1, out.length, out);
};
// split a product at its top level: '2*(x+1)^2*(x-1)' -> ['2', 'x+1', 'x+1', 'x-1']
function topFactors(t){
  const out = []; let d = 0, cur = '';
  const push = q => { q = q.trim(); if (!q) return; while (wrapped(q) && /^\(\(.*\)\^\d+\)$/.test(q)) q = q.slice(1, -1); let m = /^\((.*)\)\^(\d+)$/.exec(q); if (m && wrapped(`(${m[1]})`)){ for (let i = 0; i < +m[2]; i++) out.push(nstr(m[1])); return; } if (wrapped(q)) q = q.slice(1, -1); out.push(nstr(q)); };
  for (const ch of t){ if (ch === '(') d++; else if (ch === ')') d--; if (ch === '*' && d === 0){ push(cur); cur = ''; } else cur += ch; }
  push(cur); return out;
}
F.horner = a => F.simplify(a);
F.limit = a => {
  const f = toSym(a[0]); let x, p = '0', dir = 'both'; const rest = a.slice(1).filter(v => !(isStr(v) && /^(left|right)$/i.test(sv(v))));
  const side = a.find(v => isStr(v) && /^(left|right)$/i.test(sv(v))); if (side) dir = sv(side).toLowerCase();
  if (rest.length === 1){ x = defaultVar(f); p = toSym(rest[0]).e[0]; } else if (rest.length >= 2){ x = varArg(rest[0]); p = toSym(rest[1]).e[0]; } else x = defaultVar(f);
  return mk(f.r, f.c, f.e.map(s => {
    let t = nstr(`limit(${s},${x},${p})`);
    if (/limit/.test(t) || dir !== 'both'){ // one-sided or unresolved: evaluate numerically near the point
      const pv = symNum(p); if (typeof pv !== 'number') return t;
      const g = h => symNum(nstr(s, {[x]: String(pv + h)}));
      const approach = sgn => { const vals = [1e-4, 1e-6, 1e-8].map(h => g(sgn * h)); if (vals.some(v => typeof v !== 'number')) return null; const last = vals[2]; if (Math.abs(last) > 1e7 && Math.abs(vals[1]) < Math.abs(last)) return last > 0 ? 'Infinity' : '-Infinity'; const r = Math.round(last * 1e6) / 1e6; return exactNum(r); };
      if (dir === 'right') return approach(1) || t; if (dir === 'left') return approach(-1) || t;
      const L = approach(-1), R = approach(1); return L === R && L ? L : 'NaN';
    }
    return t;
  }));
};
F.taylor = a => {
  const f = toSym(a[0]); let x = null, n = 6, p = '0';
  for (let i = 1; i < a.length; i++){
    const v = a[i];
    if (isStr(v) && /^order$/i.test(sv(v))){ n = M.S(a[++i]); continue; }
    if (isStr(v) && /^expansionpoint$/i.test(sv(v))){ p = toSym(a[++i]).e[0]; continue; }
    if (!x && (isSym(v) || isStr(v))){ x = varArg(v); continue; }
    p = toSym(v).e[0];
  }
  x = x || defaultVar(f);
  return mk(f.r, f.c, f.e.map(s => { let d = s, fact = 1; const terms = []; for (let k = 0; k < n; k++){ if (k) fact *= k; const ck = nstr(`(${d})/${fact}`, undefined); const val = nstr(ck, {[x]: p}); if (val !== '0') terms.push(`(${val})*(${x}-(${p}))^${k}`); d = nstr(`diff(${d},${x})`); } return nstr(terms.join('+') || '0'); }));
};
F.series = F.taylor;
F.laplace = a => { const f = toSym(a[0]); const t = a[1] ? varArg(a[1]) : 't', s = a[2] ? varArg(a[2]) : 's'; return mk(f.r, f.c, f.e.map(x => nstr(`laplace(${x},${t},${s})`))); };
F.ilaplace = a => { const f = toSym(a[0]); const s = a[1] ? varArg(a[1]) : 's', t = a[2] ? varArg(a[2]) : 't'; return mk(f.r, f.c, f.e.map(x => nstr(`ilt(${x},${s},${t})`))); };
F.partfrac = a => { const f = toSym(a[0]); const x = a[1] ? varArg(a[1]) : defaultVar(f); return mk(f.r, f.c, f.e.map(s => nstr(`partfrac(${s},${x})`))); };
F.symsum = a => { const f = toSym(a[0]); const k = varArg(a[1]), lo = toSym(a[2]).e[0], hi = toSym(a[3]).e[0]; return mk(1, 1, [nstr(`sum(${f.e[0]},${k},${lo},${hi})`)]); };
F.numden = (a, nout) => { const f = toSym(a[0]); const parts = f.e.map(s => { const t = pretty(nstr(`simplify(${s})`)); const m = splitFrac(t); return m; }); const N0 = mk(f.r, f.c, parts.map(p => nstr(fromMatlab(p[0])))), D0 = mk(f.r, f.c, parts.map(p => nstr(fromMatlab(p[1])))); return nout >= 2 ? [N0, D0] : N0; };
function splitFrac(t){ // top-level a/b in printed form
  let depth = 0; for (let i = t.length - 1; i >= 0; i--){ const c = t[i]; if (c === ')') depth++; else if (c === '(') depth--; else if (c === '/' && depth === 0){ const n = t.slice(0, i), d = t.slice(i + 1); if (/[+-]/.test(t.replace(/\([^()]*\)/g, '').slice(0, i).replace(/^-/, ''))) return [t, '1']; return [n.replace(/^\((.*)\)$/, '$1'), d.replace(/^\((.*)\)$/, '$1')]; } }
  return [t, '1'];
}
F.coeffs = (a, nout) => { const f = toSym(a[0]); const x = a[1] && !isStr(a[1]) ? varArg(a[1]) : defaultVar(f); const c = ner(`coeffs(${f.e[0]},${x})`); const els = (c.elements || c.symbol.elements).map(e => nstr(e.toString())); const pairs = els.map((s, k) => [s, k]).filter(p => p[0] !== '0').reverse(); const out = mk(1, pairs.length, pairs.map(p => p[0]).reverse()); if (nout >= 2) return [out, mk(1, pairs.length, pairs.map(p => nstr(`${x}^${p[1]}`)).reverse())]; return out; };
F.sym2poly = a => { const f = toSym(a[0]); const x = defaultVar(f); const c = ner(`coeffs(expand(${f.e[0]}),${x})`); const els = (c.elements || c.symbol.elements).map(e => symNum(e.toString())); if (els.some(v => typeof v !== 'number')) fail('The input is not a polynomial with numeric coefficients.'); return rowv(els.reverse()); };
B.poly2sym = a => { const c = numArg(a[0]), x = a[1] ? varArg(a[1]) : 'x', n = N(c); const terms = []; for (let k = 0; k < n; k++){ const v = c.re[k]; if (v) terms.push(`(${exactNum(v)})*${x}^${n - 1 - k}`); } return mk(1, 1, [nstr(terms.join('+') || '0')]); };
F.poly2sym = a => { const c = toSym(a[0]), x = a[1] ? varArg(a[1]) : 'x', n = c.r * c.c; return mk(1, 1, [nstr(c.e.map((s, k) => `(${s})*${x}^${n - 1 - k}`).join('+'))]); };
F.vpa = a => { const f = toSym(a[0]), d = a[1] ? M.S(a[1]) : 32; return mk(f.r, f.c, f.e.map(s => { try { const t = ner(s).evaluate().text('decimals', d); if (/^-?[\d.]+$/.test(t) && d <= 15) return String(Number(Number(t).toPrecision(d))); if (/^-?[\d.]+$/.test(t)){ const [i, fr = ''] = t.split('.'); const keep = Math.max(0, d - i.replace('-', '').length); return fr ? `${i}.${fr.slice(0, keep)}` : i; } return t; } catch (e){ return s; } })); };
B.digits = () => num(32);
B.vpa = a => F.vpa([toSym(a[0]), ...a.slice(1)]);
F.pretty = (a, n, ip) => { ip.out(symDisp(null, a[0]).replace(/^/gm, '  ')); };
F.latex = a => { const f = toSym(a[0]); return str(f.r * f.c === 1 ? ner(f.e[0]).toTeX() : '\\left(\\begin{array}{' + 'c'.repeat(f.c) + '}' + Array.from({length: f.r}, (_, i) => Array.from({length: f.c}, (_, j) => ner(f.e[i + j * f.r]).toTeX()).join(' & ')).join(' \\\\ ') + '\\end{array}\\right)'); };
F.isAlways = a => M.bool(OBJ.sym.truth(toSym(a[0])));
F.lhs = a => { const f = a[0]; return mk(f.r, f.c, f.e.map(s => nstr(s.split('=')[0]))); };
F.rhs = a => { const f = a[0]; return mk(f.r, f.c, f.e.map(s => nstr(s.split('=')[1] || '0'))); };
F.fplot = (a, nout, ip) => B.fplot(a.map(v => isSym(v) ? M.toHandle(v, ip) : v), nout, ip);
F.ezplot = F.fplot; F.fsurf = (a, n, ip) => B.fsurf(a.map(v => isSym(v) ? M.toHandle(v, ip) : v), n, ip); F.fmesh = F.fsurf; F.ezsurf = F.fsurf; F.fimplicit = (a, n, ip) => B.fimplicit(a.map(v => isSym(v) ? M.toHandle(v, ip) : v), n, ip);
F.fcontour = (a, n, ip) => B.fimplicit(a, n, ip);
// sym expression to a MATLAB function handle (element-wise operators)
function toMatlabCode(s){ return pretty(s).replace(/\^/g, '.^').replace(/\*/g, '.*').replace(/(?<![.\d])\/(?!\/)/g, './').replace(/\bInf\b/g, 'Inf'); }
function matlabFn(s, vars){ const code = `@(${vars.join(',')}) ${toMatlabCode(s)}`; const prog = M.parse(`__h__ = ${code};`); return {k: 'fh', params: vars, body: prog.body[0].rhs.body, cap: new Map()}; }
F.matlabFunction = a => {
  const f = toSym(a[0]); let vars = null;
  for (let i = 1; i + 1 < a.length; i += 2) if (/^vars$/i.test(sv(a[i]))){ const v = a[i + 1]; vars = v.k === 'cell' ? v.v.map(x => toSym(x).e[0]) : toSym(v).e; }
  if (!vars) vars = symvars(f);
  if (f.r * f.c === 1) return matlabFn(f.e[0], vars);
  const rows = []; for (let i = 0; i < f.r; i++){ const r = []; for (let j = 0; j < f.c; j++) r.push(toMatlabCode(f.e[i + j * f.r])); rows.push(r.join(', ')); }
  const prog = M.parse(`__h__ = @(${vars.join(',')}) [${rows.join('; ')}];`); return {k: 'fh', params: vars, body: prog.body[0].rhs.body, cap: new Map()};
};
M.toHandle = (v, ip) => { if (isSym(v)) return F.matlabFunction([v]); if (isStr(v)){ const s = sv(v); const vars = []; for (const m of s.matchAll(/\b([a-z])\b/g)) if (!vars.includes(m[1]) && m[1] !== 'e' && m[1] !== 'i') vars.push(m[1]); const prog = M.parse(`__h__ = @(${(vars.length ? vars : ['x']).join(',')}) ${s.replace(/(?<!\.)\^/g, '.^').replace(/(?<!\.)\*/g, '.*').replace(/(?<!\.)\//g, './')};`); return {k: 'fh', params: vars.length ? vars : ['x'], body: prog.body[0].rhs.body, cap: new Map()}; } return v; };

/* ---------- creating symbols ---------- */
B.sym = a => {
  need(); if (!a.length) fail('Not enough input arguments.');
  const v = a[0];
  if (isStr(v) && a.length >= 2 && !isStr(a[1])){ // sym('a', [2 3]) -> matrix of a1_1 ...
    const d = arr(a[1]), r = d[0], c = d.length > 1 ? d[1] : d[0], base = sv(v), e = [];
    for (let j = 0; j < c; j++) for (let i = 0; i < r; i++) e.push(r === 1 || c === 1 ? `${base}${r === 1 ? j + 1 : i + 1}` : `${base}${i + 1}_${j + 1}`);
    return mk(r, c, e);
  }
  if (isStr(v)){ const s = sv(v).trim(); if (/^[A-Za-z]\w*$/.test(s)) return mk(1, 1, [s]); return mk(1, 1, [nstr(fromMatlab(s))]); }
  return toSym(v);
};
B.str2sym = a => B.sym([a[0]]);
B.syms = (a, nout, ip, sc) => {
  need(); const names = [], fns = [];
  for (const x of a){ const s = sv(x); if (/^(real|positive|integer|rational|clear|complex)$/.test(s)) continue; const m = s.match(/^([A-Za-z]\w*)(\(.*\))?$/); if (!m) fail(`Invalid variable name '${s}'.`); if (m[2]){ const g = m[2].slice(1, -1).split(',').map(q => q.trim()); if (!g.every(q => /^[A-Za-z]\w*$/.test(q))) fail(`Invalid variable name '${s}'.`); g.forEach(q => { if (!names.includes(q)) names.push(q); }); if (g.length > 1) fail('Unknown functions of several variables are not supported; use one, like y(t).'); fns.push([m[1], g[0]]); continue; } names.push(m[1]); }
  if (nout) return mk(1, names.length, names);
  for (const n of names) ip.setVar(sc || ip.base, n, mk(1, 1, [n]));
  for (const [y, t] of fns){ FN[y] = t; ip.setVar(sc || ip.base, y, mk(1, 1, [`${y}__D0`], {args: [t]})); }
};
B.symfun = a => { const f = toSym(isStr(a[0]) ? B.sym([a[0]]) : a[0]), g = a[1] ? toSym(a[1]).e : symvars(f); return mk(f.r, f.c, f.e.slice(), {args: g}); };
M.symKit = {FN, PTS, ptIndex, nstr, mk, toSym, isSym, exactNum, symNum, fromMatlab, dt, pretty: s => pretty(s)};
B.assume = B.assumeAlso = () => undefined;
B.isSym = a => M.bool(isSym(a[0]));
});
