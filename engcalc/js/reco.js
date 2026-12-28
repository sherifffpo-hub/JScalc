/* Recommendations for Notes, built on ready-made engines instead of home-grown ones:
   - reading handwriting: Google's handwriting recognizer (the engine behind Google Input Tools / Gboard
     handwriting) when online; the on-device CNN in ink.js when offline or as a tie-breaker;
   - working the maths: nerdamer (symbolic solve / factor / expand / diff / integrate / systems),
     mathsteps by Socratic (step-by-step equation solving and simplifying), math.js (numbers);
   - logic: the Quine–McCluskey minimizer in logic.js.
   EC.reco.read(block) → Promise<text>, EC.reco.work(text) → a card model {kind, head, steps, ...}. */
(function(){
'use strict';
const R = EC.reco = {};
const NER = () => window.nerdamer, MS = () => window.mathsteps, M = () => (EC.pureM || EC.M)(); // natural log, like nerdamer

/* ---------------- reading ---------------- */
const API = 'https://inputtools.google.com/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8';
let offlineUntil = 0;
R.online = () => navigator.onLine !== false && Date.now() > offlineUntil;
async function google(groups){ // groups: [[strokes]] → [[candidates]] (one request each, sent together)
  const body = {options: 'enable_pre_space', requests: groups.map(ss => {
    const b = EC.ink.bbox(ss);
    return {writing_guide: {writing_area_width: Math.round(b.x1 + 40), writing_area_height: Math.round(b.y1 + 40)},
      ink: ss.map(s => [s.p.map(q => Math.round(q[0])), s.p.map(q => Math.round(q[1])), []]), language: 'en', max_num_results: 10, max_completions: 0};
  })};
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 3500);
  try{
    const r = await fetch(API, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), signal: ac.signal});
    const j = await r.json();
    if (j[0] !== 'SUCCESS') throw new Error('recognizer: ' + j[0]);
    return j[1].map(x => x[1] || []);
  }catch(e){ offlineUntil = Date.now() + 60000; throw e; }
  finally{ clearTimeout(to); }
}
R.google = google;
// candidate text → maths text
function normal(s){
  return s.replace(/\s+/g, '').replace(/[×✕✖X]/g, 'x').replace(/(\d|\))x(?=\d)|\)x(?=\()/g, m => m.slice(0, -1) + '×').replace(/[−–—_]/g, '-').replace(/[•∙⋅]/g, '·').replace(/ϕ/g, 'φ').replace(/ϵ/g, 'ε').replace(/µ/g, 'μ').replace(/Ω/g, 'Ω').replace(/∆/g, 'Δ').replace(/∑/g, 'Σ')
    .replace(/(sin|cos|tan|sec|csc|cot|ln|log)(\d*(?:[a-zπθαβγδλμφψω]|$))(?![a-z(])/g, (m, f, a) => a ? `${f}(${a})` : m)
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/[‘’`´]/g, "'")
    .replace(/(\d)[oO](?=\d|$)/g, '$10').replace(/^[oO](?=\d)/, '0').replace(/(\d)[lI|](?=\d)/g, '$11').replace(/^[lI|](?=\d)/, '1');
}
const FN = ['asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'log', 'ln', 'sqrt', 'exp', 'abs', 'pi', 'infinity'];
// how plausible a reading is as maths (lower is better)
function cost(t, local){
  let c = 0;
  if (!t) return 99;
  if (!parses(t)) c += 40;
  if (/\*/.test(t)) c += 3;                                  // usually a misread x
  const words = (t.match(/[a-z]{2,}/gi) || []).filter(w => !FN.some(f => w.toLowerCase().includes(f)));
  c += words.length * 6;
  if (/[^0-9a-zA-Z+\-*/^=().,'√π<>≤≥≠±∂×÷·∫Σ∞θαβγδελμρστφψωΩΔ]/.test(t)) c += 8;
  if (/[A-Z]/.test(t) && /[a-z]/.test(t.replace(/sin|cos|tan|log|ln|sqrt|exp|abs|pi/g, ''))) c += 4; // mixed case: rare
  if (local && t === local) c -= 2;
  if (/^[=+*/^)]|[=+\-*/^(]$/.test(t)) c += 10;
  return c;
}
const RELS = /<=|>=|[=<>≤≥≠]/;
function parses(t){
  if (isBool(t)) return true;
  try{ const S = t.split(RELS); S.forEach(side => { if (!side) throw 0; M().parse(toMath(side.replace(/±/g, '+').replace(/^\+/, ''))); }); return (t.replace(/[<>]=/g, '<').match(/=/g) || []).length <= (/[<>≤≥≠]/.test(t) ? 0 : 1) && S.length < 4; }catch(e){ return false; }
}
// pick the best reading: one request per run of same-level symbols (baseline / exponent), then the best combination
R.read = async (blk) => {
  const local = blk.text || '';
  if (blk.struct) return {text: local, src: 'device'};   // fractions, roots, integrals and sums: a line reader would flatten them
  if (!R.online() || !blk.alts || !blk.alts.length) return {text: local, src: 'device'};
  const runs = [];
  blk.alts.forEach(a => { const last = runs[runs.length - 1]; if (last && last.sup === !!a.sup) last.ss.push(...a.ss); else runs.push({sup: !!a.sup, ss: a.ss.slice()}); });
  const cands = await google(runs.map(r => r.ss));
  // beam over runs: keep the 12 best partial strings
  let beam = [{s: '', c: 0}];
  runs.forEach((r, i) => {
    const list = (cands[i] || []).slice(0, 6).map(normal).filter(Boolean);
    if (!list.length) list.push('?');
    const next = [];
    beam.forEach(b => list.forEach((t, k) => next.push({s: b.s + (r.sup ? (t.length > 1 ? `^(${t})` : '^' + t) : t), c: b.c + k * .7})));
    beam = next.sort((a, b) => a.c - b.c).slice(0, 12);
  });
  const best = beam.map(b => ({s: b.s, c: b.c + cost(b.s, local)})).sort((a, b) => a.c - b.c)[0];
  if (!best || best.c >= 40) return {text: local, src: 'device'};
  return {text: merge(best.s, blk), src: 'google'};
};
// where the two readers disagree on a single symbol, trust the device on what it is sure of
// (its geometric rules for − = . and the slant test for / are reliable; Google often reads / as 1)
function merge(g, blk){
  const dev = blk.alts.map(a => a.c).join('');
  if (blk.alts.some(a => a.c.length > 1) || g.includes('^') || g.length !== dev.length || g === dev) return g;
  let out = '';
  for (let k = 0; k < g.length; k++){
    const a = blk.alts[k];
    out += g[k] !== a.c && (a.p >= .97 || ['/', '-', '=', '.', '÷', '·', '×'].includes(a.c)) && !(a.c === '/' && /[\d]/.test(g[k]) && g[k] !== '1') ? a.c : g[k];
  }
  return parses(out) && cost(out) <= cost(g) + 1 ? out : g;
}
R._merge = merge;

/* ---------------- maths text ---------------- */
// implicit multiplication the way people write it: 2x, 3(x+1), xy, x(x+1), (x+1)(x-1), 2sin(x)
function toMath(s){
  s = String(s).replace(/\b(sin|cos|tan|sec|csc|cot|ln|log)(\d*[a-z])(?![a-z(])/g, '$1($2)').replace(/−/g, '-').replace(/[×·]/g, '*').replace(/∞/g, 'Infinity')
    .replace(/(sin|cos|tan|sec|csc|cot|ln|log)([θαβγδλμφψωπ])/g, '$1($2)').replace(/([\da-zA-Z)θαβγδελμρστφψωΩΔπ])(?=[θαβγδελμρστφψωΩΔπ√])/g, (m, c, i, t) => /(?:^|[^a-z])(?:sin|cos|tan|sec|csc|cot|ln|log)$/.test(t.slice(0, i + 1)) ? c : c + '*').replace(/([θαβγδελμρστφψωΩΔπ])(?=[\da-zA-Z(])/g, '$1*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/√\s*\(/g, 'sqrt(').replace(/√([\wθαβγδελμρστφψωΩΔ]+)/g, 'sqrt($1)').replace(/\bln\(/g, 'log(');
  // split letter runs that are not function names: "xy" → "x*y"
  s = s.replace(/[a-z]{2,}/gi, w => { let out = '', i = 0; while (i < w.length){ const f = FN.find(q => w.slice(i).toLowerCase().startsWith(q)); if (f){ out += (out ? '*' : '') + w.substr(i, f.length); i += f.length; } else { out += (out ? '*' : '') + w[i]; i++; } } return out; });
  s = s.replace(/\*(asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|log|sqrt|exp|abs)\*?\(/g, '*$1(').replace(/(^|[^a-z])(asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|log|sqrt|exp|abs)\*\(/g, '$1$2(');
  s = s.replace(/(\d)\s*(?=[a-z(])/gi, '$1*').replace(/\)\s*(?=[\w(])/g, ')*').replace(/\b([a-z])(?=\()/gi, (m, v, o, str) => FN.includes(v) ? v : v + '*');
  return s;
}
R.toMath = toMath;
const pretty = s => String(s).replace(/(\w+|\([^()]*\))\^\(1\/2\)/g, '√$1').replace(/\*(\w+|\([^()]*\))\^\(-1\/2\)/g, '/√$1').replace(/(\w+|\([^()]*\))\^\(-1\/2\)/g, '1/√$1').replace(/\bpi\b/g, 'π').replace(/\bInfinity\b/g, '∞').replace(/\blog\(/g, 'ln(').replace(/\s*\*\s*/g, '·').replace(/(?<![√\d]\d*)(\d+)·([a-zπ(])/gi, '$1$2').replace(/-/g, '−').replace(/\^\(([^()]+)\)/g, '<sup>$1</sup>').replace(/\^(−?[\w.]+)/g, '<sup>$1</sup>').replace(/sqrt/g, '√').replace(/\bpi\b/g, 'π');
R.pretty = pretty;
const vars = t => { const s = new Set(); try{ t.split(RELS).forEach(side => M().parse(toMath(side)).traverse((n, path, parent) => { if (n.isSymbolNode && !(parent && parent.isFunctionNode && path === 'fn') && !['pi', 'e', 'i', 'Infinity'].includes(n.name)) s.add(n.name); })); }catch(e){} return [...s].sort(); };
R.vars = vars;
// electrical symbols carry their unit in the answer: V/v → V, I/i₁ → A, R → Ω, P → W
const UNIT = n => /^[Vv](_?[A-Za-z0-9]{1,4})?$/.test(n) ? 'V' : /^(I(_?[A-Za-z0-9]{1,4})?|i_?[A-Za-z0-9]{1,4})$/.test(n) ? 'A' : /^R(_?[A-Za-z0-9]{1,4})?$/.test(n) ? 'Ω' : /^P(_?[A-Za-z0-9]{1,4})?$/.test(n) ? 'W' : '';
R.unitOf = UNIT;
const withU = (n, a) => { const u = UNIT(n); if (!u) return ''; const d = typeof a === 'number' ? a : decimal(a); return d !== '' && d != null && isFinite(+d) ? ' ' + u : ''; };
const num = v => { const x = +(+v).toPrecision(8); return Object.is(x, -0) ? '0' : String(x); };
function decimal(ex){
  try{ const t = NER()(ex).evaluate().text('decimals'); let x = Number(t);
    if (!isFinite(x)){ try{ const v = M().evaluate(toMath(t)); if (typeof v === 'number') x = v; }catch(e){} } // "−54/17" stays a fraction in nerdamer
    return isFinite(x) ? num(x) : t.replace(/(\d+\.\d{6})\d+/g, '$1'); }catch(e){ return null; } }
// "{a, b}" → ['a', 'b'] (top-level commas only)
function list(s){ s = String(s).trim().replace(/^[{[]|[}\]]$/g, ''); const out = []; let d = 0, cur = ''; for (const ch of s){ if ('([{'.includes(ch)) d++; if (')]}'.includes(ch)) d--; if (ch === ',' && !d){ out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }
const quiet = f => { const e = console.error, l = console.log; console.error = console.log = () => {}; try{ return f(); }catch(err){ return null; }finally{ console.error = e; console.log = l; } };

/* ---------------- logic: Boolean expressions ---------------- */
function isBool(t){ const r = t.replace(/^[A-Z]\w*=/, ''); return /[A-Z]/.test(r) && /^[A-Z01+'()·.*!~¬ ]+$/.test(r) && !/[a-z]/.test(r); }
R.isBool = isBool;
function boolEval(expr, names){ // AB + C' (A+B)' → function of an assignment
  let i = 0; const s = expr.replace(/\s+/g, '').replace(/[·.*]/g, '');
  const or = () => { let f = and(); while (s[i] === '+'){ i++; const a = f, b = and(); f = v => a(v) || b(v); } return f; };
  const and = () => { let f = un(); while (i < s.length && /[A-Z01(!~¬]/.test(s[i])){ const a = f, b = un(); f = v => a(v) && b(v); } return f; };
  const un = () => { if (s[i] === '!' || s[i] === '~' || s[i] === '¬'){ i++; const a = un(); return post(v => !a(v)); } return post(atom()); };
  const post = f => { while (s[i] === "'"){ i++; const a = f; f = v => !a(v); } return f; };
  const atom = () => {
    const c = s[i++];
    if (c === '('){ const f = or(); if (s[i++] !== ')') throw new Error('missing )'); return f; }
    if (c === '0' || c === '1'){ const k = c === '1'; return () => k; }
    if (/[A-Z]/.test(c)){ const k = names.indexOf(c); return v => v[k]; }
    throw new Error('unexpected ' + (c || 'end'));
  };
  const f = or(); if (i < s.length) throw new Error('unexpected ' + s[i]); return f;
}
function workBool(t){
  const m = t.match(/^([A-Z]\w*)=(.+)$/), out = m ? m[1] : 'F', ex = m ? m[2] : t;
  const names = [...new Set(ex.match(/[A-Z]/g))].sort(), n = names.length;
  if (n > 6) throw new Error('Up to 6 inputs');
  const f = boolEval(ex, names), ones = [];
  for (let k = 0; k < 1 << n; k++){ const v = names.map((_, j) => !!(k >> (n - 1 - j) & 1)); if (f(v)) ones.push(k); }
  const r = EC.logic.sop(n, ones, [], names);
  const rows = []; for (let k = 0; k < 1 << n; k++) rows.push(names.map((_, j) => k >> (n - 1 - j) & 1).join('') + ' → ' + (ones.includes(k) ? 1 : 0));
  return {kind: 'bool', out, names, n, ones, expr: r.expr, primes: r.primes,
    head: `<b>${out} = ${r.expr}</b>`, steps: [`Inputs: ${names.join(', ')} (${1 << n} rows)`, `Truth table: ${out} = 1 on rows Σm(${ones.join(',') || '—'})`, `Karnaugh map / Quine–McCluskey groups the 1s into ${r.primes.length} implicant${r.primes.length === 1 ? '' : 's'}`, `Minimal sum of products: <b>${out} = ${r.expr}</b>`], table: rows};
}

/* ---------------- equations ---------------- */
const MSTEP = {
  SUBTRACT_FROM_BOTH_SIDES: 'Subtract from both sides', ADD_TO_BOTH_SIDES: 'Add to both sides', MULTIPLY_TO_BOTH_SIDES: 'Multiply both sides',
  DIVIDE_FROM_BOTH_SIDES: 'Divide both sides', MULTIPLY_BOTH_SIDES_BY_NEGATIVE_ONE: 'Multiply both sides by −1', MULTIPLY_BOTH_SIDES_BY_INVERSE_FRACTION: 'Multiply both sides by the reciprocal',
  SWAP_SIDES: 'Swap the sides', SIMPLIFY_LEFT_SIDE: 'Simplify the left side', SIMPLIFY_RIGHT_SIDE: 'Simplify the right side', SIMPLIFY_ARITHMETIC: 'Do the arithmetic',
  SIMPLIFY_FRACTION: 'Simplify the fraction', ADD_FRACTIONS: 'Add the fractions', MULTIPLY_FRACTIONS: 'Multiply the fractions', BREAK_UP_FRACTION: 'Split the fraction',
  COLLECT_AND_COMBINE_LIKE_TERMS: 'Collect like terms', ADD_POLYNOMIAL_TERMS: 'Add like terms', DISTRIBUTE: 'Expand the brackets', FACTOR_SUM_PRODUCT_RULE: 'Factor (sum–product rule)',
  FACTOR_DIFFERENCE_OF_SQUARES: 'Factor (difference of squares)', FACTOR_PERFECT_SQUARE: 'Factor (perfect square)', FIND_ROOTS: 'Each factor can be zero',
  REMOVE_ADDING_ZERO: 'Drop the + 0', REMOVE_MULTIPLYING_BY_ONE: 'Drop the × 1', CANCEL_TERMS: 'Cancel', EXPAND_EXPONENT: 'Write the power as a product',
  REARRANGE_COEFF: 'Rearrange', COMMON_DENOMINATOR: 'Common denominator', CANCEL_MINUSES: 'Cancel the minus signs', SIMPLIFY_SIGNS: 'Simplify the signs', RESOLVE_DOUBLE_MINUS: 'Two minuses make a plus'
};
function msteps(eq){
  const ms = MS(); if (!ms) return null;
  const st = quiet(() => ms.solveEquation(eq)); if (!st || !st.length) return null;
  const out = []; let prev = '';
  st.forEach(s => { const e = s.newEquation.ascii().replace(/\s+/g, ' '); if (e === prev) return; prev = e; out.push(`${MSTEP[s.changeType] || s.changeType.toLowerCase().replace(/_/g, ' ')}: <span class="ltr">${pretty(e)}</span>`); });
  const last = st[st.length - 1].newEquation.ascii().replace(/\s+/g, '');
  return {steps: out, done: /^[a-z]=(\[.*\]|-?[\d./]+)$/.test(last)};
}
const NOWAY = () => `<b>${EC.NOWAY || ''}</b>`;
function inequality(t){
  const r = EC.ineq.solve(t.split(/(<=|>=|[<>≤≥≠])/).map((q, i) => i % 2 ? q : toMath(q)).join(' ')); if (!r.v) return {kind: 'check', head: r.check ? '<b>True ✓</b>' : '<b>False ✗</b>', steps: r.steps};
  return {kind: 'inequality', v: r.v, set: r.set, none: r.none, head: `<b>${r.text}</b>`, steps: [...r.steps, r.svg, r.none ? NOWAY() : ''].filter(Boolean), write: [r.none ? 'no solution' : r.text]};
}
// one line with ±: both signs worked out
function both(t){ const m = t.match(/^([a-z])=(.+)$/), L = ['+', '-'].map(s => { const e = toMath((m ? m[2] : t).replace(/±/g, s).replace(/^\+/, '')), x = quiet(() => NER()(`simplify(${e})`).toString()); return [s, x, quiet(() => decimal(x))]; }); if (L.some(q => q[1] == null)) throw new Error('Could not work out both signs.');
  const nm = m ? m[1] + ' = ' : ''; return {kind: 'expr', head: L.map(q => `<b>${nm}${pretty(q[1])}</b>`).join(' or '), steps: L.map(q => `With ${q[0] === '+' ? '+' : '−'}: ${nm}${pretty(q[1])}${q[2] && q[2] !== q[1] ? ` ≈ ${q[2]}` : ''}`), write: L.map(q => nm + q[1])}; }
function solveOne(t, v){
  const ner = NER(), eq = t.split('=').map(toMath).join('='), steps = [];
  const sol = quiet(() => ner.solve(eq, v));
  const periodic = sol && /_n/.test(sol.toString());
  // periodic answers come as a + 2·n·π: list the principal ones (n = 0)
  let ans = sol ? list(sol.toString()).filter(s => !/unsolved/.test(s)).map(a => /_n/.test(a) ? (quiet(() => ner(a).sub('_n', '0').toString()) || a) : a) : [];
  ans = [...new Set(ans)].sort((p, q) => (+decimal(p) || 0) - (+decimal(q) || 0));
  const real = ans.filter(a => !/\bi\b/.test(a.replace(/pi|sin|exp/g, ''))), cplx = ans.filter(a => !real.includes(a));
  // sin, cos, tan of the unknown only: every root is one of a few plus n periods
  if (EC.ineq && /sin|cos|tan|sec|csc|cot/.test(eq)){ let g = null; try { const [a, b] = eq.split('='); g = EC.ineq.general(a, b, v); } catch (e){}
    if (g && g.none) return {kind: 'equation', v, ans: [], complex: [], none: true, head: '<b>no real solution</b>', steps: [...g.steps, NOWAY()], write: []};
    if (g && g.all) return {kind: 'equation', v, ans: [], complex: [], head: '<b>true for every value</b>', steps: g.steps, write: []};
    if (g) return {kind: 'equation', v, ans: g.ans, periodic: true, complex: [], head: g.fam.map(q => `<b>${v} = ${q.t}</b>`).join(' or '), steps: g.steps, write: g.fam.map(q => `${v} = ${q.t}`)}; }
  const ms = msteps(t.replace(/\s+/g, ''));
  let ok = ms && ms.done;
  if (ok) steps.push(...ms.steps);
  else {
    // fall back: quadratic formula / factoring / numeric, with the device engine's own steps
    let q = null; try{ q = EC.ink.solveEq(t); }catch(e){}
    const lhs = toMath(t.split('=')[0]), rhs = toMath(t.split('=')[1] || '0');
    const fac = quiet(() => ner(`factor(expand((${lhs})-(${rhs})))`).toString());
    if (q && q.kind === 'quadratic') steps.push(...q.steps.map(s => Array.isArray(s) ? s.join(' ') : s));
    else {
      steps.push(`Bring everything to one side: <span class="ltr">${pretty(quiet(() => ner(`expand((${lhs})-(${rhs}))`).toString()) || `(${lhs})-(${rhs})`)} = 0</span>`);
      if (fac && /\)\*?\(|\)\^/.test(fac)) steps.push(`Factor: <span class="ltr">${pretty(fac)} = 0</span> — each factor can be zero`);
      if (q && q.kind === 'numeric' && !ans.length){ ans = q.ans.slice().sort((p, r) => Math.abs(p) - Math.abs(r)).slice(0, 6).sort((p, r) => p - r).map(x => num(x)); steps.push('Solved numerically (Newton’s method); the roots nearest 0 are shown.'); }
    }
  }
  const shown = real.length ? real : ans.filter(a => !cplx.includes(a));
  shown.forEach(a => { const d = decimal(a); steps.push(`<b>${v} = ${pretty(a)}${withU(v, a)}</b>${d && d !== a && !/[a-z]/i.test(d) && d !== num(a) ? ` ≈ ${d}${withU(v, a)}` : ''}`); });
  if (periodic) steps.push(`Periodic: add any multiple of the period (n = 0, ±1, ±2, …): ${list(sol.toString()).map(pretty).join(', ').replace(/_n/g, 'n')}`);
  if (!shown.length && cplx.length) steps.push(`No real solution. Complex: ${cplx.map(a => `${v} = ${pretty(a)}`).join(', ')}`);
  // check by substitution
  const chk = shown.slice(0, 3).map(a => { try{ const x = decimal(a), L = M().evaluate(toMath(t.split('=')[0]), {[v]: +x}), Rr = M().evaluate(toMath(t.split('=')[1]), {[v]: +x}); return Math.abs(L - Rr) < 1e-6 * (1 + Math.abs(L)); }catch(e){ return null; } });
  if (chk.length && chk.every(c => c === true)) steps.push(`Check: substituting back makes both sides equal ✓`);
  return {kind: 'equation', v, ans: shown, periodic, complex: !shown.length ? cplx : [],
    head: shown.length ? shown.map(a => `<b>${v} = ${pretty(a)}${withU(v, a)}</b>`).join(' or ') + (shown.length === 1 && decimal(shown[0]) && /[a-z^/]/i.test(shown[0]) ? ` ≈ ${decimal(shown[0])}${withU(v, shown[0])}` : '') : cplx.length ? '<b>no real solution</b>' : '<b>no solution found</b>', steps,
    write: shown.map(a => `${v} = ${a.length > 14 && decimal(a) ? decimal(a) : a.replace(/\*/g, '')}${withU(v, a)}`)};
}
function solveFor(t, vs){ // one equation in several letters: solve for the most natural one
  const v = vs.includes('y') ? 'y' : vs.includes('x') ? 'x' : vs[vs.length - 1];
  const r = quiet(() => NER().solve(t.split('=').map(toMath).join('='), v));
  const ans = r ? list(r.toString()).map(a => quiet(() => NER()(`expand(${a})`).toString()) || a) : [];
  return {kind: 'rearrange', v, head: ans.length ? ans.map(a => `<b>${v} = ${pretty(a)}</b>`).join(' or ') : 'Could not rearrange', steps: [`Unknowns: ${vs.join(', ')} — one equation, so I solved it for ${v}.`, ...ans.map(a => `${v} = ${pretty(a)}`), vs.length === 2 ? 'Write a second equation under it and I will solve the pair as a system.' : ''].filter(Boolean),
    plot: vs.length === 2 && v === 'y' && ans.length === 1 && vs.includes('x') ? ans[0] : null, write: ans.map(a => `${v} = ${a.replace(/\*/g, '')}`)};
}
// several equations → a system (nerdamer), with Cramer's rule steps when it is linear
R.system = texts => {
  const eqs = texts.map(t => t.split('=').map(toMath).join('=')), vs = [...new Set(texts.flatMap(vars))].sort();
  const steps = [`${texts.length} equations, unknowns ${vs.join(', ')}`];
  // linear? coefficients by differentiation
  let lin = true; const A = [], b = [];
  try{
    eqs.forEach(e => { const [l, r] = e.split('='), f = M().parse(`(${l})-(${r})`), row = vs.map(v => { const d = M().derivative(f, v); if (d.toString().match(/[a-z]/i)) lin = false; return +d.evaluate(); }); A.push(row); b.push(-f.evaluate(Object.fromEntries(vs.map(v => [v, 0])))); });
  }catch(e){ lin = false; }
  let sol = {};
  if (lin && A.length === vs.length){
    const D = M().det(A);
    steps.push(`Matrix form A·X = B: A = [${A.map(r => r.map(num).join(', ')).join('; ')}], B = [${b.map(num).join(', ')}]`);
    steps.push(`det A = ${num(D)}${Math.abs(D) < 1e-12 ? ' = 0 ⇒ no unique solution' : ''}`);
    if (Math.abs(D) > 1e-12) vs.forEach((v, k) => { const Ak = A.map((r, i) => r.map((q, j) => j === k ? b[i] : q)), Dk = M().det(Ak); sol[v] = Dk / D; steps.push(`Cramer: ${v} = det A<sub>${v}</sub> / det A = ${num(Dk)} / ${num(D)} = <b>${EC.ink.frac(Dk / D)}${withU(v, Dk / D)}</b>`); });
  }
  if (!Object.keys(sol).length){
    const r = quiet(() => NER().solveEquations(eqs).toString());
    if (r) list(r).forEach(dic => list(dic).forEach(p => { const [k, v] = p.split('=>').map(s => s.trim()); if (k) sol[k] = v; }));
    steps.push(Object.keys(sol).length ? 'Solved by substitution (nerdamer).' : 'No solution found.');
  }
  const keys = Object.keys(sol);
  return {kind: 'system', vs, sol, head: keys.length ? keys.map(k => `<b>${k} = ${typeof sol[k] === 'number' ? EC.ink.frac(sol[k]) : pretty(sol[k])}${withU(k, sol[k])}</b>`).join(', ') : '<b>no unique solution</b>', steps,
    write: keys.map(k => `${k} = ${typeof sol[k] === 'number' ? EC.ink.frac(sol[k]) : sol[k]}${withU(k, sol[k])}`)};
};

/* ---------------- functions and expressions ---------------- */
function study(ex){
  const ner = NER(), e = toMath(ex), st = [];
  let base = null; try{ base = EC.ink.studyFn(e); }catch(err){}
  const d1 = quiet(() => ner(`diff(${e},x)`).toString()), d2 = d1 && quiet(() => ner(`diff(${d1},x)`).toString());
  const roots = quiet(() => list(ner.solve(`${e}=0`, 'x').toString()).filter(a => !/\bi\b|_n/.test(a)));
  const crit = d1 && quiet(() => list(ner.solve(`${d1}=0`, 'x').toString()).filter(a => !/\bi\b|_n/.test(a)));
  const F = quiet(() => ner(`integrate(${e},x)`).toString());
  st.push(`f(x) = <span class="ltr">${pretty(e)}</span>`);
  const y0 = quiet(() => decimal(ner(e, {x: 0}).toString())); if (y0 != null) st.push(`y-intercept: f(0) = <b>${y0}</b>`);
  st.push(roots && roots.length ? `Roots, f(x) = 0: ${roots.slice(0, 6).map(a => `<b>x = ${pretty(a)}</b>${/[a-z^/]/i.test(a) ? ` ≈ ${decimal(a)}` : ''}`).join(', ')}` : base ? base.steps.find(s => /^Roots/.test(s)) || 'No real roots found.' : 'No real roots found.');
  if (d1) st.push(`Derivative: f′(x) = <span class="ltr">${pretty(d1)}</span>`);
  if (crit && crit.length){
    st.push('Stationary points, f′(x) = 0: ' + crit.slice(0, 5).map(a => { const x = +decimal(a), s2 = quiet(() => +ner(d2, {x: String(x)}).evaluate().text('decimals')), y = quiet(() => decimal(ner(e, {x: String(x)}).toString())); const k = s2 > 1e-9 ? 'minimum' : s2 < -1e-9 ? 'maximum' : 'inflection / flat'; return `x = ${pretty(a)} → f = ${y} (<b>${k}</b>, f″ ${k === 'minimum' ? '&gt; 0' : k === 'maximum' ? '&lt; 0' : '= 0'})`; }).join('; '));
  } else if (base) { const s = base.steps.find(q => /^Stationary|^No stationary/.test(q)); if (s) st.push(s); }
  if (d2) st.push(`Second derivative: f″(x) = <span class="ltr">${pretty(d2)}</span>`);
  if (base){ const s = base.steps.find(q => /^End behaviour/.test(q)); if (s) st.push(s); }
  if (F && !/integrate/.test(F)) st.push(`Antiderivative: ∫ f(x) dx = <span class="ltr">${pretty(F)}</span> + C`);
  return {kind: 'function', expr: e, head: `Function of x — ${roots && roots.length ? `roots ${roots.slice(0, 3).map(pretty).join(', ')}` : 'no real roots'}${d1 ? `; f′(x) = ${pretty(d1)}` : ''}`, steps: st, plot: e};
}
function expression(t){
  const ner = NER(), e = toMath(t), vs = vars(t), st = [];
  if (!vs.length){
    const ms = MS() && quiet(() => MS().simplifyExpression(e.replace(/\s+/g, '')));
    let v; try{ v = M().evaluate(e); }catch(err){ v = null; }
    if (ms && ms.length) ms.forEach(s => st.push(`${MSTEP[s.changeType] || s.changeType.toLowerCase().replace(/_/g, ' ')}: <span class="ltr">${pretty(s.newNode.toString())}</span>`));
    const vs2 = typeof v === 'number' ? num(v) : v != null ? M().format(v, {precision: 8}) : '?';
    st.push(`<b>= ${vs2}</b>`);
    return {kind: 'value', head: `<b>${pretty(t)} = ${vs2}</b>`, steps: st, write: [`= ${vs2}`]};
  }
  const simp = quiet(() => ner(`simplify(${e})`).toString()), exp = quiet(() => ner(`expand(${e})`).toString()), fac = quiet(() => ner(`factor(${e})`).toString());
  const ms = MS() && quiet(() => MS().simplifyExpression(e));
  if (ms && ms.length) ms.forEach(s => st.push(`${MSTEP[s.changeType] || s.changeType.toLowerCase().replace(/_/g, ' ')}: <span class="ltr">${pretty(s.newNode.toString())}</span>`));
  if (simp) st.push(`Simplified: <b class="ltr">${pretty(simp)}</b>`);
  if (exp && exp !== simp) st.push(`Expanded: <span class="ltr">${pretty(exp)}</span>`);
  if (fac && fac !== exp && fac !== simp) st.push(`Factored: <span class="ltr">${pretty(fac)}</span>`);
  if (vs.length === 1 && vs[0] === 'x'){ const r = study(t); return Object.assign(r, {steps: st.concat(r.steps.slice(1))}); }
  return {kind: 'expr', head: `<b>${pretty(simp || e)}</b>`, steps: st};
}

// calculus written out: d/dx(...), ∫ ... dx, ∫_0^1 ... dx, Σ_(n=1)^10 ...
const G = 'θαβγδελμρστφψωΩΔ', LIM = `(\\((?:[^()]|\\([^()]*\\))*\\)|[-−]?\\d+(?:\\.\\d+)?(?:\\/\\d+)?|[-−]?[a-zπ∞${G}])`;
const HEAD = new RegExp(`^(?:_${LIM}\\^${LIM}|\\^${LIM}_${LIM}|_${LIM})?(.*)$`), bare = x => x && x.replace(/^\((.*)\)$/, '$1');
const lims = r => { const m = r.replace(/^\s+/, '').match(HEAD); return {lo: bare(m[1] || m[4] || m[5]), hi: bare(m[2] || m[3]), rest: m[6].replace(/\s+/g, '').replace(/=$/, '')}; };
const flatSteps = L => L.map(q => Array.isArray(q) ? `<b>${q[0]}</b>${q[1] && q[1].length ? '<br>' + [].concat(q[1]).join('<br>') : ''}` : q);
const sym = (s, a, b) => s.replace(new RegExp(`(?<![A-Za-z${G}])${a}(?![A-Za-z${G}(])`, 'g'), b);
function integral(r){
  const {lo, hi, rest} = lims(r); let m, e = rest.replace(new RegExp(`^\\(([^()]*?)d([a-z${G}])\\)\\/(\\(.*\\)|[\\w${G}]+)$`), (q, a, v, d) => `(${a || 1})/${d}d${v}`);
  if (!(m = e.match(new RegExp(`^(.*)d([a-z${G}])$`)))) throw new Error('Write the integral with its dx at the end, on a line of its own.');
  const v = m[2], f = toMath(m[1].replace(/[·×]$/, '') || '1'), CI = EC.calcint, CM = EC.calcmore, X = sym(f, v, 'x'), clean1 = vars(X).every(q => q === 'x') && (v === 'x' || !vars(f).includes('x'));
  if (lo == null){
    let F = null, st = null;
    if (CI && clean1) try { const A = CI.antiderivative(X, 'x'); if (v === 'x'){ F = A.text; st = flatSteps(A.steps); return {kind: 'calc', head: `<b>∫ = ${A.html} + C</b>`, steps: st, write: [`= ${F} + C`]}; } } catch (err){}
    F = quiet(() => NER()(`integrate(${f},${v})`).toString()); if (!F || /integrate/.test(F)) throw new Error('No antiderivative found with the rules here.');
    return {kind: 'calc', head: `<b>∫ = ${pretty(F)} + C</b>`, steps: [`Integrate ${pretty(f)} with respect to ${v}`, `= <b>${pretty(F)} + C</b>`], write: [`= ${F} + C`]};
  }
  if (hi == null) throw new Error('The upper limit is missing.');
  const L = [lo, hi].map(q => toMath(q));
  if (CM && clean1 && !vars(L.join('+')).length){ const o = CM.definite({F: X, a: L[0].replace(/Infinity/, 'inf'), b: L[1].replace(/Infinity/, 'inf')}), a = o.ans, val = a.conv === false ? 'diverges' : a.exact && a.exact !== num(a.I) ? `${a.exact} ≈ ${num(+(+a.I).toPrecision(7))}` : num(+(+a.I).toPrecision(9)); return {kind: 'calc', head: `<b>∫ ${a.conv === false ? 'diverges' : '= ' + val}</b>`, steps: (v === 'x' ? [] : [`Written with x in place of ${v}: the name of the variable does not change the value.`]).concat(flatSteps(o.steps)), write: a.conv === false ? ['diverges'] : [`= ${val}`]}; }
  const F = quiet(() => NER()(`integrate(${f},${v})`).toString()); if (!F || /integrate/.test(F) || /Infinity/.test(L.join())) throw new Error('No closed form found for this integral with letters in it.');
  const at = q => quiet(() => NER()(F).sub(v, `(${q})`).toString()), val = quiet(() => NER()(`expand((${at(L[1])})-(${at(L[0])}))`).toString()); if (!val) throw new Error('Could not put the limits in.');
  return {kind: 'calc', head: `<b>∫ = ${pretty(val)}</b>`, steps: [`Antiderivative: F(${v}) = ${pretty(F)}`, `F(${pretty(L[1])}) − F(${pretty(L[0])})`, `= <b>${pretty(val)}</b>`], write: [`= ${val}`]};
}
function sum(r){
  const {lo, hi, rest} = lims(r), m = lo && lo.replace(/\s+/g, '').match(/^([a-z])=(.+)$/); if (!m || hi == null || !rest) throw new Error('Write the sum with its limits: n = 1 below and the last value above.');
  const v = m[1], e = toMath(rest), a = Number(M().evaluate(toMath(m[2]))), inf = /∞/.test(hi), other = vars(e).filter(q => q !== v), st = [`Terms: ${pretty(e)} for ${v} = ${m[2]}${inf ? `, ${+m[2] + 1}, … without end` : ` to ${hi}`}`];
  if (!Number.isInteger(a)) throw new Error(`${v} must start at a whole number.`);
  const code = M().compile(e), t = n => { const x = code.evaluate({[v]: n}); return typeof x === 'number' ? x : NaN; };
  if (inf){
    if (other.length) throw new Error('A sum without end needs numbers only.');
    st.push(`First terms: ${[0, 1, 2, 3].map(k => num(+t(a + k).toPrecision(6))).join(' + ')} + …`);
    const q = [5, 9, 14].map(k => t(a + k + 1) / t(a + k)), done = (h, w) => ({kind: 'calc', head: `<b>Σ ${h}</b>`, steps: st, write: [w || h]});
    if (q.every(z => isFinite(z) && Math.abs(z - q[0]) < 1e-9) && Math.abs(t(a + 1) / t(a) - q[0]) < 1e-9){ const z = q[0]; st.push(`Geometric series: first term ${num(t(a))}, ratio r = ${EC.ink.frac(z)}`); if (Math.abs(z) >= 1){ st.push('|r| ≥ 1, so it diverges'); return done('diverges'); } const S = t(a) / (1 - z); st.push(`S = a/(1 − r) = <b>${EC.ink.frac(S)}</b>`); return done('= ' + EC.ink.frac(S)); }
    const N = [1000, 2000, 4000], A = N.map(k => t(a + k)); let S = 0;
    if (A.every(z => Math.abs(z) < 1e-14) || Math.abs(t(a + 60) / t(a + 59)) < .9){ for (let k = 0; k < 4000; k++){ const z = t(a + k); if (!isFinite(z)) break; S += z; if (Math.abs(z) < 1e-17 * Math.abs(S) && k > 20) break; } st.push(`Ratio test: |a(n+1)/a(n)| stays below 1 (it is ${num(+Math.abs(t(a + 60) / t(a + 59)).toPrecision(3)) } at the 60th term), so it converges`, `Adding the terms: S ≈ <b>${num(+S.toPrecision(9))}</b>`); return done('≈ ' + num(+S.toPrecision(9))); }
    if (!A.every(isFinite)) throw new Error('The terms have no value far out.');
    if (Math.abs(A[2]) > .5 * Math.abs(A[0]) && Math.abs(A[2]) > 1e-3 || Math.abs(A[2]) >= Math.abs(A[0])){ st.push('The terms do not go to 0, so it diverges'); return done('diverges'); }
    if (A.some((z, i) => Math.sign(z) !== Math.sign(t(a + N[i] + 1)))){ let p = 0; const K = 4001; for (let k = 0; k < K; k++) p += t(a + k); const L = []; let z = p; for (let k = 0; k < 14; k++){ L.push(z); z += t(a + K + k); } let R1 = L; while (R1.length > 1) R1 = R1.slice(1).map((y, i) => (y + R1[i]) / 2); st.push('Alternating signs with terms that shrink to 0: it converges (Leibniz)', `Averaged partial sums: S ≈ <b>${num(+R1[0].toPrecision(8))}</b>`); return done('≈ ' + num(+R1[0].toPrecision(8))); }
    const p = -Math.log2(Math.abs(A[2] / A[1])); st.push(`Far out the terms behave like 1/n<sup>${num(+p.toPrecision(3))}</sup>`);
    if (p <= 1.0005){ st.push('The power is not above 1, so it diverges, as the harmonic series does'); return done('diverges'); } if (p < 1.2) throw new Error('The terms shrink too slowly to decide here.');
    const part = n => { let z = 0; for (let k = 0; k < n; k++) z += t(a + k); return z; }, h = [2000, 4000, 8000, 16000].map(part); let T = h; for (let k = 0, w = Math.round(p * 1e3) / 1e3 - 1; k < 3; k++) T = T.slice(1).map((y, i) => y + (y - T[i]) / (2 ** (w + k) - 1)); st.push(`Partial sums to 16000 terms, carried on to the limit: S ≈ <b>${num(+T[0].toPrecision(7))}</b>`); return done('≈ ' + num(+T[0].toPrecision(7)));
  }
  const up = toMath(hi), sy = vars(up);
  if (!sy.length && !other.length){
    const b = Number(M().evaluate(up)); if (!Number.isInteger(b)) throw new Error('The last value must be a whole number.'); if (b - a > 1e6) throw new Error('Too many terms (up to a million).'); if (b < a) return {kind: 'calc', head: '<b>Σ = 0</b>', steps: st.concat('There are no terms.'), write: ['= 0']};
    let S = 0, c = 0; for (let n = a; n <= b; n++){ const y = t(n) - c, z = S + y; c = z - S - y; S = z; } const show = b - a < 6 ? Array.from({length: b - a + 1}, (_, k) => t(a + k)) : [t(a), t(a + 1), t(a + 2), null, t(b)];
    st.push(show.map(x => x == null ? '…' : num(+x.toPrecision(6))).join(' + '), `= <b>${num(S)}</b>`); return {kind: 'calc', head: `<b>Σ = ${num(S)}</b>`, steps: st, write: [`= ${num(S)}`]};
  }
  // a polynomial summed up to a letter: closed form through its first values, checked at more points
  if (sy.length === 1 && !other.length && sy[0] !== v){ const N = sy[0], T = [0]; for (let k = 0; k < 14; k++) T.push(T[k] + t(a + k)); const D = []; let row = T.slice(); while (row.length){ D.push(row[0]); row = row.slice(1).map((y, i) => y - row[i]); } let d = D.length - 1; while (d && Math.abs(D[d]) < 1e-6) d--;
    if (d <= 9 && D.every(isFinite)){ const n = `(${up}-(${a})+1)`; let ex = '0', fall = '1', fc = 1; for (let k = 0; k <= d; k++){ if (k){ fall += `*(${n}-${k - 1})`; fc *= k; } ex += `+(${Math.round(D[k] * 1e6) / 1e6})*${fall}/${fc}`; } const F = quiet(() => NER()(`factor(expand(${ex}))`).toString()); if (F){ st.push('A sum of powers: the closed form is a polynomial, found from the first values and checked against more of them', `= <b>${pretty(F)}</b>`); return {kind: 'calc', head: `<b>Σ = ${pretty(F)}</b>`, steps: st, write: [`= ${F}`]}; } } }
  throw new Error('No closed form found for this sum.');
}
function calculus(t0){
  let m; const src = t0.trim(), t = src.replace(/\s+/g, '').replace(new RegExp(`^\\(?d\\/\\(d([a-z${G}])\\)\\)?`), 'd/d$1');
  if ((m = t.match(/^d\/d([a-zθφαβωτ])\((.+)\)$/)) && bal(m[2]) || (m = t.match(/^d\/d([a-zθφαβωτ])(.+)$/))){
    const v = m[1], e = toMath(m[2].replace(/=$/, '')), d = quiet(() => NER()(`diff(${e},${v})`).toString()); if (d == null) throw new Error('Could not differentiate this.');
    return {kind: 'calc', head: `<b>d/d${v} = ${pretty(d)}</b>`, steps: [`Differentiate term by term: d/d${v} [${pretty(e)}]`, `= <b>${pretty(d)}</b>`], write: [`= ${d}`]};
  }
  if ((m = t.match(/^\(?∂\/\(?∂([a-zθφαβωτ])\)*(.+)$/))){ // a partial derivative: the other letters stay constant
    const v = m[1], body = m[2].replace(/=$/, ''), e = toMath(bal(body) ? body : body.replace(/\)$/, '')), d = quiet(() => NER()(`diff(${e},${v})`).toString()); if (d == null) throw new Error('Could not differentiate this.');
    const o = vars(e).filter(q => q !== v);
    return {kind: 'calc', head: `<b>∂/∂${v} = ${pretty(d)}</b>`, steps: [`Differentiate [${pretty(e)}] with respect to ${v}${o.length ? `, holding ${o.join(', ')} constant` : ''}`, `= <b>${pretty(d)}</b>`, ...o.slice(0, 2).map(q => { const x = quiet(() => NER()(`diff(${e},${q})`).toString()); return x == null ? '' : `For comparison ∂/∂${q} = ${pretty(x)}`; }).filter(Boolean)], write: [`= ${d}`]};
  }
  if (src[0] === '∫') return integral(src.slice(1));
  if (src[0] === 'Σ' || src[0] === '∑') return sum(src.slice(1));
  return null;
}
const bal = s => { let d = 0; for (const c of s){ if (c === '(') d++; if (c === ')' && --d < 0) return false; } return !d; };

// what goes on the page: 2*x → 2x, pi → π
const page = s => String(s).replace(/\b(\w+)\^\(1\/2\)/g, '√$1').replace(/(\d)\*(?=[a-zπ(])/gi, '$1').replace(/\*/g, '·').replace(/pi(?![a-z])/g, 'π');
R.work = text => { const w = work(text); if (w && w.write) w.write = w.write.map(page); return w; };
const work = text => {
  const t = String(text).replace(/\s+/g, '');
  if (!t) return null;
  if (isBool(t)) return workBool(t);
  const c = calculus(String(text)); if (c) return c;
  if (/[∫Σ]/.test(t)) throw new Error('Write the integral or the sum on a line of its own.');
  let m;
  if ((m = t.match(/^(?:y|f\(x\))=(.+)$/)) && vars(m[1]).every(v => v === 'x') && vars(m[1]).length) return study(m[1]);
  if (/[<>≤≥≠]/.test(t)) return inequality(t);
  if (/±/.test(t)) return both(t);
  if (t.includes('=')){
    const vs = vars(t);
    if (!vs.length){ const [a, b] = t.split('=').map(s => M().evaluate(toMath(s))); const ok = Math.abs(a - b) < 1e-9 * (1 + Math.abs(a)); return {kind: 'check', head: ok ? '<b>True ✓</b>' : '<b>False ✗</b>', steps: [`Left = ${num(a)}, right = ${num(b)}`]}; }
    if (vs.length === 1) return solveOne(t, vs[0]);
    return solveFor(t, vs);
  }
  return expression(t);
};
// is a reading worth a suggestion card?
R.mathy = t => { t = String(t || '').replace(/\s+/g, ''); if (t.length < 2) return false; if (/^\(?[d∂]\/\(?[d∂][a-zθφαβωτ]/.test(t) || /^∫.+d[a-zθφαβωτ]/.test(t) || /^Σ_/.test(t)) return true; if (isBool(t)) return /[+']/.test(t) || /=/.test(t); return parses(t) && (/[=+\-*/^×÷·√<>≤≥≠±]/.test(t) || /^(d\/d|∫)/.test(t) || /[a-z]\(/.test(t)); };
})();
