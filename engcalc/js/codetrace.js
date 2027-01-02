/* Tracing C and C++: the program really runs, and stops for a moment before every statement to show its memory.
   The compiler writes the program as LLVM text with debug information. weave() puts a call in front of every statement, at every variable and at the
   start and end of every function; then it is compiled as usual. watch() gets those calls while the program runs and reads the memory by the types
   of the program. No DOM; also loads in Node. weave and watch are sent to the workers as text, so they use nothing from outside themselves.
   EC.codetrace = {segs, weave, watch, LIMIT} */
(function(root){
'use strict';
const LIMIT = {steps: 4000};

/* ---------- a program as statements: [from, to, kind]; kind 0 = a word such as "for (", which is no step of its own ---------- */
function segs(src){
  const s = src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, m => m.replace(/[^\n]/g, m[0] === '/' ? ' ' : '_')).replace(/^[ \t]*#(?:[^\n]*\\\n)*[^\n]*/gm, m => m.replace(/[^\n]/g, ' ')), L = [], S = []; let a = 0, round = 0;
  const cut = (b, k = 1) => { while (a < b && /\s/.test(s[a])) a++; let e = b; while (e > a && /\s/.test(s[e - 1])) e--; if (e > a) L.push([a, e, k]); a = b; };
  const word = /(?:for|while|if|switch|catch)\b(?:\s*constexpr\b)?\s*\(|(?:else|do|try)\b|(?:public|private|protected)\s*:(?!:)|(?:case\b[^:;{}]*|default\s*):(?!:)/y;
  for (let i = 0; i < s.length; i++){
    const c = s[i]; if (/[A-Za-z]/.test(c) && !/[\w.]/.test(s[i - 1] || ' ')){ word.lastIndex = i; const m = word.exec(s); if (m && round === 0){ cut(i); i += m[0].length - 1; if (m[0].endsWith('(')) S.push({d: round++, ctl: true}); cut(i + 1, 0); continue; } while (/\w/.test(s[i + 1] || ' ')) i++; continue; }
    if (c === '('){ S.push({d: round++}); } else if (c === ')'){ const t = S.pop(); round = Math.max(0, round - 1); if (t && t.ctl){ cut(i); a = i + 1; } }
    else if (c === ';'){ if (round === 0 || S.length && S[S.length - 1].ctl){ cut(i); a = i + 1; } }
    else if (c === '{'){ if (round) continue; /* {1, 2, 3} belongs to its statement */ const h = s.slice(a, i); if (/(?:=|\]|,|\{|return)\s*$/.test(h) || /^\s*[\w:<>*&\s]+\s\w+\s*$/.test(h) && !/\b(?:class|struct|union|enum|namespace|extern|const|override|final|noexcept)\b/.test(h) && /^\{[^{};]*\}\s*[;,]/.test(s.slice(i, i + 2000))){ let d = 0; for (; i < s.length; i++){ if (s[i] === '{') d++; else if (s[i] === '}' && --d === 0) break; } continue; } cut(i); a = i + 1; }
    else if (c === '}' && !round){ cut(i); L.push([i, i + 1, 2]); a = i + 1; }
  }
  cut(s.length); return L;
}

/* ---------- inside the compiler's worker ----------
   ll: the LLVM text. files: name → text. got: {S: steps, V: variables, T: types, F: functions}, filled further with every part of the program */
function weave(ll, files, got, segs){
  const R = ll.split('\n'), M = new Map(), seen = new Map(); for (let i = R.length - 1; i >= 0; i--){ const l = R[i]; if (l[0] === '!'){ const k = l.indexOf(' = '); if (k > 0) M.set(l.slice(1, k), l.slice(k + 3)); } else if (l[0] === '}') break; }
  const list = s => { const o = []; let d = 0, q = false, a = 0; for (let i = 0; i < s.length; i++){ const c = s[i]; if (c === '"') q = !q; else if (q) continue; else if (c === '(' || c === '{') d++; else if (c === ')' || c === '}') d--; else if (c === ',' && !d){ o.push(s.slice(a, i).trim()); a = i + 1; } } const r = s.slice(a).trim(); if (r) o.push(r); return o; };
  const get = id => { if (id === undefined || id === null) return null; id = String(id).replace(/^!/, ''); if (seen.has(id)) return seen.get(id); const t = M.get(id); let o = null; if (t){ const m = /^(?:distinct )?!(DI\w+)\((.*)\)$/.exec(t); if (m){ o = {is: m[1], id}; for (const p of list(m[2])){ const k = p.indexOf(': '); let v = p.slice(k + 2); if (v[0] === '"') v = v.slice(1, -1).replace(/\\([0-9A-F]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16))); o[p.slice(0, k)] = v; } } else if (/^(?:distinct )?!\{/.test(t)) o = list(t.slice(t.indexOf('{') + 1, -1)); } seen.set(id, o); return o; };
  const fileOf = o => { const f = o && get(o.file); if (!f) return ''; const n = String(f.filename).split(/[\\/]/).pop(); return Object.prototype.hasOwnProperty.call(files, n) && !/(?:^|\/)ec\/|\/usr\//.test(f.filename + '/' + (f.directory || '')) ? n : ''; };
  /* types, by number */
  const TN = new Map(), T = got.T, strip = o => { while (o && (o.tag === 'DW_TAG_typedef' || o.tag === 'DW_TAG_const_type' || o.tag === 'DW_TAG_volatile_type' || o.tag === 'DW_TAG_restrict_type' || o.tag === 'DW_TAG_atomic_type')) o = get(o.baseType); return o; };
  const type = id => {
    const o = strip(get(id)); if (!o) return -1; if (TN.has(o.id)) return TN.get(o.id); const t = {k: '?', n: o.name || '', z: (+o.size || 0) / 8}, n = T.push(t) - 1; TN.set(o.id, n);
    if (o.is === 'DIBasicType'){ const e = o.encoding; t.k = e === 'DW_ATE_boolean' ? 'b' : e === 'DW_ATE_float' ? 'f' : /char/.test(e) && t.z === 1 && /char$/.test(t.n) ? 'c' : e === 'DW_ATE_UTF' || /wchar_t|char\d/.test(t.n) ? 'i' : 'i'; t.s = /signed/.test(e) && !/unsigned/.test(e); if (/^unsigned char$/.test(t.n)) t.s = false; if (!t.z && t.n === 'void') t.k = '?'; }
    else if (o.is === 'DIDerivedType'){ if (o.tag === 'DW_TAG_pointer_type' || o.tag === 'DW_TAG_reference_type' || o.tag === 'DW_TAG_rvalue_reference_type'){ t.k = o.tag === 'DW_TAG_pointer_type' ? 'p' : 'r'; t.z = 4; t.b = o.baseType ? type(o.baseType) : -1; const b = T[t.b]; t.n = (b ? b.n || (b.k === 'u' ? 'function' : '?') : 'void') + (t.k === 'p' ? '*' : '&'); } }
    else if (o.is === 'DISubroutineType'){ t.k = 'u'; t.n = 'function'; }
    else if (o.is === 'DICompositeType'){
      if (o.tag === 'DW_TAG_array_type'){ const S = get(o.elements) || [], D = S.map(x => { const r = get(x); return r && r.count !== undefined ? r.count : null; }); let b = type(o.baseType); const el = T[b]; for (let i = D.length - 1; i >= 0; i--){ const last = i === 0, me = last ? t : {}, c = D[i]; me.k = 'a'; me.b = b; if (c !== null && /^-?\d+$/.test(c)) me.c = +c; else { me.c = 0; if (c) me.cv = got.part + '.' + String(c).slice(1); } const B = T[b]; me.z = me.c * (B ? B.z : 0); me.n = `${el ? el.n : ''}${D.slice(i).map(x => `[${/^\d+$/.test(x) ? x : ''}]`).join('')}`; b = last ? n : T.push(me) - 1; } if (!D.length){ t.k = 'a'; t.b = b; t.c = 0; } }
      else if (o.tag === 'DW_TAG_enumeration_type'){ t.k = 'e'; t.e = {}; for (const x of get(o.elements) || []){ const e = get(x); if (e) t.e[e.value] = e.name; } }
      else { const std = !fileOf(o); t.k = 'o'; t.m = []; if (std && /^basic_string<char\b/.test(t.n)){ t.k = 's'; t.n = 'string'; } else if (std && /^vector<(?!bool)/.test(t.n)){ const p = get((get(o.templateParams) || [])[0]); t.k = 'v'; t.b = p ? type(p.type) : -1; t.n = `vector<${T[t.b] ? T[t.b].n : ''}>`; } else if (std){ t.k = 'l'; t.n = t.n.replace(/<.*$/, '').replace(/^basic_/, ''); }
        else { if (o.tag === 'DW_TAG_union_type') t.un = 1; for (const x of get(o.elements) || []){ const e = get(x); if (!e || e.is !== 'DIDerivedType') continue; const off = (+e.offset || 0) / 8; if (e.tag === 'DW_TAG_inheritance'){ if (/Virtual/.test(e.flags || '')){ t.vb = 1; continue; } const b = type(e.baseType); t.m.push(['', off, b]); } else if (e.tag === 'DW_TAG_member'){ if (/StaticMember/.test(e.flags || '')) continue; if (/^_vptr/.test(e.name || '')){ t.vt = 1; continue; } if (/BitField/.test(e.flags || '')){ t.m.push([e.name, off, -1, +e.size]); continue; } t.m.push([e.name || '', off, type(e.baseType)]); } } } }
    }
    return n; };
  /* statements */
  const SG = {}, segOf = f => SG[f] || (SG[f] = (() => { const t = files[f], A = [0]; for (let i = t.indexOf('\n'); i >= 0; i = t.indexOf('\n', i + 1)) A.push(i + 1); return {A, L: segs(t)}; })());
  const find = (f, l, c) => { const q = segOf(f); if (!l || l > q.A.length) return null; const p = q.A[l - 1] + Math.max(0, c - 1); let a = 0, b = q.L.length - 1, r = null; while (a <= b){ const m = a + b >> 1; if (q.L[m][0] <= p){ r = m; a = m + 1; } else b = m - 1; } return r === null || q.L[r][1] <= p ? null : q.L[r]; };
  const line = (f, p) => { const A = segOf(f).A; let a = 0, b = A.length - 1; while (a < b){ const m = a + b + 1 >> 1; if (A[m] <= p) a = m; else b = m - 1; } return a + 1; };
  const SN = new Map(), chain = (sc, fn) => { const o = []; for (let k = 0; sc && k < 60; k++){ const s = get(sc); if (!s) break; if (s.is === 'DISubprogram') break; o.push(s.id); sc = s.scope; } return o; };
  const step = (f, g, scope, fn) => { const C = chain(scope).join(), key = `${f}:${g[0]}:${C}:${fn}`; if (SN.has(key)) return SN.get(key); const l = line(f, g[0]), A = segOf(f).A, q = segOf(f).L, i = q.indexOf(g), l2 = line(f, Math.max(g[0], g[1] - 1)); got.S.push({f, l, l2, c: g[0] - A[l - 1], e: g[1] - A[l2 - 1], x: files[f].slice(g[0], g[1]).replace(/\s+/g, ' ').slice(0, 160), b: C ? C.split(',').map(x => got.part + '.' + x) : [], k: g[2] === 2 ? 'end' : g.head ? 'head' : '', fn}); SN.set(key, got.S.length - 1); return got.S.length - 1; };
  const VN = new Map(), variable = id => { if (VN.has(id)) return VN.get(id); const v = get(id); if (!v || !v.type) { VN.set(id, -1); return -1; } const sc = get(v.scope), blk = []; if (sc && sc.is !== 'DISubprogram') blk.push(sc.id); got.V.push({n: v.name || '', t: type(v.type), a: v.arg !== undefined, b: blk.length ? got.part + '.' + blk[0] : '', l: +v.line || 0, h: /Artificial/.test(v.flags || '') && v.name !== 'this' || !v.name || /^__/.test(v.name), id: got.part + '.' + id.replace('!', '')}); VN.set(id, got.V.length - 1); return got.V.length - 1; };
  /* things outside functions, static ones and static members */
  const G = []; for (const l of R){ if (l[0] !== '@') continue; const m = /^(@(?:"[^"]+"|[\w.$]+)) = .*?((?:, !dbg !\d+)+)/.exec(l); if (!m) continue; for (const d of m[2].matchAll(/!dbg !(\d+)/g)){ const e = get(d[1]), v = e && get(e.var); if (!v || !fileOf(v)) continue; const sc = get(v.scope), dc = get(v.declaration), own = dc ? get(dc.scope) : null, fn = sc && /DISubprogram|DILexicalBlock/.test(sc.is) ? (() => { let s = sc; while (s && s.is !== 'DISubprogram') s = get(s.scope); return s ? s.name : ''; })() : ''; got.V.push({n: own ? `${own.name}::${v.name}` : v.name, t: type(v.type), g: 1, fn, l: +v.line || 0}); G.push([got.V.length - 1, m[1]]); } }
  const globs = G.map(([i, a]) => `  call void @ec_glob(i32 ${i}, ptr ${a})`);
  /* functions */
  const names = new Set(); for (const l of R) if (l.startsWith('define ')){ const m = /@("[^"]+"|[\w.$]+)\(/.exec(l); if (m) names.add(m[1]); }
  const out = [];
  for (let i = 0; i < R.length; i++){
    const l = R[i]; if (!l.startsWith('define ')){ out.push(l); continue; } let j = i; while (R[j] !== '}') j++;
    const dm = /!dbg !(\d+)[^"]*\{$/.exec(l), sp = dm && get(dm[1]), f = sp && fileOf(sp), nm = (/@("[^"]+"|[\w.$]+)\(/.exec(l) || [])[1] || '', init = sp && /^__cxx_global_var_init|^_GLOBAL__/.test(sp.name || ''), twin = nm.replace(/C1E/, 'C2E').replace(/D[01]Ev$/, 'D2Ev');
    const skip = !sp || !f || (/Artificial/.test(sp.flags || '') && !init) || /^__(?!cxx_global)/.test(sp.name) || twin !== nm && names.has(twin) || /D0Ev$/.test(nm);
    if (skip){ for (let k = i; k <= j; k++) out.push(R[k]); i = j; continue; }
    const B = []; for (let k = i + 1; k < j; k++){ let t = R[k]; /* invoke and switch take several lines */ while (k + 1 < j && (/^\s{8,}(?:to|unwind) /.test(R[k + 1]) || /^\s+switch [^\n]*\[/.test(t) && !/^\s*\]/m.test(t.slice(1)))) t += '\n' + R[++k]; B.push(t); } const blocks = []; let cur = {n: '', a: 0, to: [], pad: '', end: false}; blocks.push(cur);
    B.forEach((t, k) => { const q = /^("[^"]+"|[\w.$-]+):/.exec(t); if (q){ if (k === 0) cur.n = q[1]; else { cur = {n: q[1], a: k, to: [], pad: '', end: false}; blocks.push(cur); } return; } const p = /^\s+(%[\w.]+) = (?:catchpad|cleanuppad)\b/.exec(t); if (p) cur.pad = p[1]; if (/^\s+(?:catchret|cleanupret)\b/.test(t)) cur.end = true; for (const x of t.matchAll(/label %("[^"]+"|[\w.$-]+)/g)) cur.to.push(x[1]); });
    const by = new Map(blocks.map(b => [b.n, b])), col = new Map(); for (const b of blocks) if (b.pad){ const Q = [b]; while (Q.length){ const x = Q.pop(); if (x !== b && (x.pad || col.has(x))) continue; col.set(x, b.pad); if (!x.end) for (const t of x.to){ const y = by.get(t); if (y && !y.pad && !col.has(y)) Q.push(y); } } }
    const owner = (() => { const d = get(sp.declaration), c = get((d || sp).scope); return c && c.is === 'DICompositeType' ? c.name : ''; })(), fn = got.F.push({n: (owner ? owner + '::' : '') + sp.name, m: sp.name === 'main' ? 1 : init ? 2 : 0, l: +sp.line || 0}) - 1;
    const headAt = (() => { const q = segOf(f), a = q.A[(+sp.line || 1) - 1] || 0; let g = q.L.find(x => x[1] > a && x[2] !== 2); if (!g) return null; const nm = sp.name.replace(/^~/, ''); for (const x of q.L) if (x[0] >= a - 400 && x[1] > a && files[f].slice(x[0], x[1]).includes(nm)){ g = x; break; } g.head = 1; return g; })();
    out.push(l); let began = false, bi = 0, lastSeg = null, tok = ''; const call = s => `  call ${s}${tok ? ` [ "funclet"(token ${tok}) ]` : ''}`, hook = (n, a) => call(`void @ec_${n}(${a}) nounwind`.replace(/ nounwind$/, '')) + (tok ? '' : ''), begin = () => { began = true; out.push(hook('enter', `i32 ${fn}`)); if (sp.name === 'main' || init) out.push(...globs); };
    let wait = false; const headStep = () => { wait = false; if (headAt && !init) out.push(hook('line', `i32 ${step(f, headAt, '!' + sp.id, fn)}`)); };
    for (let k = 0; k < B.length; k++){
      const t = B[k]; if (bi + 1 < blocks.length && blocks[bi + 1].a === k){ bi++; lastSeg = null; out.push(t); tok = col.get(blocks[bi]) || ''; continue; } if (bi === 0 && k === 0 && /^[\w.$-]+:/.test(t)){ out.push(t); continue; } if (!t.trim()){ out.push(t); continue; }
      if (!began && !/^\s+%[\w.]+ = alloca /.test(t)){ begin(); wait = true; }
      const d = /^\s+#dbg_declare\(ptr (%"[^"]+"|%[\w.]+), (!\d+), !DIExpression\(([^)]*)\)/.exec(t);
      if (d){ out.push(t); const e = d[3].trim(); if (e && e !== 'DW_OP_deref') continue; const v = variable(d[2].slice(1)); if (v >= 0){ if (wait && !got.V[v].a) headStep(); out.push(hook('var', `i32 ${v}, ptr ${d[1]}, i32 ${e ? 1 : 0}`)); } continue; }
      const q = /, !dbg !(\d+)/.exec(t), op = t.trimStart(), free = !/^(?:%[\w.]+ = )?(?:phi|catchpad|cleanuppad|catchswitch|landingpad)\b/.test(op);
      if (q && free){ const o = get(q[1]); if (o && !o.inlinedAt && +o.line){ let sc = get(o.scope), F2 = f; for (let n = 0; sc && sc.is !== 'DISubprogram' && n < 60; n++) sc = get(sc.scope); const lex = get(o.scope); if (lex && lex.file) F2 = fileOf(lex) || f; if (sc === sp || sc && sc.id === sp.id){ const g = find(F2, +o.line, +o.column || 1); if (g && g[2] && g !== headAt && g !== lastSeg){ if (wait) headStep(); lastSeg = g; out.push(hook('line', `i32 ${step(F2, g, o.scope, fn)}`)); } } } }
      if (wait && /^(?:br|switch|unreachable|resume|cleanupret|catchret)\b|^(?:%[\w.]+ = )?invoke\b/.test(op)) headStep();
      if (/^ret\b/.test(op)){ if (wait) headStep(); out.push(hook('leave', `i32 ${fn}`)); } out.push(t);
    }
    out.push('}'); i = j;
  }
  const at = out.findIndex(l => l.startsWith('define ')), D = ['enter(i32', 'leave(i32', 'line(i32', 'var(i32, ptr, i32', 'glob(i32, ptr'].map(s => `declare void @ec_${s}) nounwind "wasm-import-module"="ec" "wasm-import-name"="t_${s.split('(')[0]}"`); out.splice(Math.max(0, at), 0, ...D, '');
  return out.join('\n');
}

/* ---------- inside the worker in which the program runs ----------
   I: what weave() collected. mem(): the memory. emit(step): one picture of the memory. Gives the functions the program calls */
function watch(I, mem, emit, limit){
  const {S, V, T, F} = I, frames = [], globs = new Map(), heap = new Map(); let n = 0, user = 0; const dec = new TextDecoder();
  const byName = new Map(); T.forEach((t, i) => { if (t.n && !byName.has(t.n)) byName.set(t.n, i); });
  let B, D; const look = () => { const b = mem().buffer; if (!B || B.buffer !== b){ B = new Uint8Array(b); D = new DataView(b); } }, ok = (a, z) => a > 0 && a + z <= B.length, bad = (a, z) => { const c = B[a]; if (c !== 0xCC && c !== 0xCD && c !== 0xDD && c !== 0xFD) return false; for (let i = 1; i < z; i++) if (B[a + i] !== c) return false; return true; };
  const num = x => Number.isInteger(x) && Math.abs(x) < 1e6 ? String(x) : !isFinite(x) ? (isNaN(x) ? 'nan' : x < 0 ? '-inf' : 'inf') : String(+x.toPrecision(6)).replace(/e([+-])(\d)$/, 'e$10$2'), ESC = {0: '\\0', 7: '\\a', 8: '\\b', 9: '\\t', 10: '\\n', 13: '\\r', 27: '\\e'};
  let left = 0, ptrs, spans; const size = (t, fr) => { const o = T[t]; if (!o) return 0; if (o.k === 'a' && o.cv && fr){ const v = fr.vars.find(x => V[x.v].id === o.cv); return v && ok(v.a, 4) ? D.getInt32(v.a, true) * size(o.b, fr) : 0; } return o.z; };
  /* text from a place up to its \0 */
  const text = a => { let e = a; while (e < B.length && e < a + 200 && B[e]) e++; for (let i = a; i < e; i++) if (B[i] < 9 || B[i] === 0xCC || B[i] === 0xCD || B[i] === 0xDD || B[i] === 0xFD) return null; return dec.decode(B.subarray(a, e)); };
  /* one box: {n name, t type, a address, v value | q garbage | c boxes, p where it points} */
  function node(name, t, a, fr, deep = 0){
    const o = T[t], x = {n: name, t: o ? o.n : '', a}; if (--left < 0){ x.v = '…'; return x; } if (!o || !ok(a, Math.max(1, o.z))){ x.v = '?'; x.q = 1; return x; } x.z = o.z;
    switch (o.k){
      case 'i': case 'b': case 'e': case 'c': case 'f': { const z = o.z; if (bad(a, z)){ x.v = '?'; x.q = 1; if (z === 4 && o.k === 'i') x.raw = String(D.getInt32(a, true)); return x; }
        if (o.k === 'f') x.v = num(z === 4 ? D.getFloat32(a, true) : z === 8 ? D.getFloat64(a, true) : 0); else if (o.k === 'c'){ const c = B[a]; x.v = ESC[c] !== undefined ? ESC[c] : c < 32 || c > 126 ? '\\x' + c.toString(16) : String.fromCharCode(c); x.ch = 1; x.raw = String(o.s === false ? c : c << 24 >> 24); } else if (o.k === 'b') x.v = B[a] === 0 ? 'false' : 'true';
        else { const i = z === 8 ? (o.s ? D.getBigInt64(a, true) : D.getBigUint64(a, true)) : z === 4 ? (o.s || o.k === 'e' ? D.getInt32(a, true) : D.getUint32(a, true)) : z === 2 ? (o.s ? D.getInt16(a, true) : D.getUint16(a, true)) : o.s ? D.getInt8(a) : B[a]; x.v = o.k === 'e' && o.e[i] !== undefined ? o.e[i] : String(i); } return x; }
      case 'p': case 'r': { if (bad(a, 4)){ x.v = '?'; x.q = 1; x.k = o.k; return x; } const p = D.getUint32(a, true), b = T[o.b]; x.k = o.k; x.p = p; x.pt = b ? b.n : ''; if (p){ ptrs.push({p, t: o.b, x}); } else x.v = 'NULL'; return x; }
      case 'a': { const el = T[o.b]; let c = o.c; const z = el ? size(o.b, fr) || el.z : 0; if (o.cv) c = z ? Math.round(size(t, fr) / z) : 0; x.k = 'a'; x.len = c; x.z = c * z; const cap = el && el.k === 'a' ? 30 : 100; x.c = []; for (let i = 0; i < Math.min(c, cap); i++) x.c.push(node(String(i), o.b, a + i * z, fr, deep + 1)); return x; }
      case 'o': { x.k = 'o'; x.c = []; if (deep > 6) return x; const add = (q, at) => { for (const [nm, off, mt, bits] of q.m){ if (mt < 0){ if (bits) x.c.push({n: nm, t: 'bits', a: at + off, v: '·'}); continue; } const M = T[mt]; if (!nm && M && M.k === 'o'){ add(M, at + off); continue; } x.c.push(node(nm, mt, at + off, fr, deep + 1)); } }; add(o, a); return x; }
      case 's': { const long = B[a] & 1 || B[a + 11] & 128, L1 = B[a + 11] & 128; let s = null; if (bad(a, 12)){ x.v = '?'; x.q = 1; return x; } if (L1){ const p = D.getUint32(a, true), m = D.getUint32(a + 4, true); if (ok(p, m) && m < 1e6) s = dec.decode(B.subarray(p, p + Math.min(m, 200))); } else s = dec.decode(B.subarray(a, a + (B[a + 11] & 127))); void long; x.v = s === null ? '?' : JSON.stringify(s); return x; }
      case 'v': { if (bad(a, 12)){ x.v = '?'; x.q = 1; return x; } const p = D.getUint32(a, true), e = D.getUint32(a + 4, true), z = T[o.b] ? T[o.b].z : 0; x.k = 'a'; const c = z && e >= p && ok(p || 1, e - p) ? (e - p) / z : 0; x.len = c; x.vec = 1; x.c = []; for (let i = 0; i < Math.min(c, 100); i++) x.c.push(node(String(i), o.b, p + i * z, fr, deep + 1)); return x; }
      default: x.v = o.k === 'l' ? '…' : ''; return x;
    }
  }
  const inBlock = p => { for (const h of heap.values()) if (p >= h.a && p < h.a + Math.max(1, h.n)) return h; for (const h of heap.values()) if (p === h.a + h.n) return h; return null; };
  function picture(i){
    look(); left = 900; ptrs = []; const s = S[i], top = frames[frames.length - 1], out = {i, f: [], g: [], h: []};
    for (const [v, a] of globs){ const q = V[v]; out.g.push(node(q.fn ? `${q.n} (static)` : q.n, q.t, a, null)); }
    frames.forEach((fr, k) => { const last = k === frames.length - 1; out.f.push({n: F[fr.fn].n, i: fr.at, v: fr.vars.filter(x => !V[x.v].h).map(x => node(V[x.v].n, V[x.v].t, x.d && ok(x.a, 4) ? D.getUint32(x.a, true) : x.a, fr))}); void last; });
    /* follow the pointers into what new made */
    const done = new Set(); for (let k = 0; k < ptrs.length && k < 400; k++){ const {p, t, x} = ptrs[k], h = inBlock(p); if (!h){ const b = T[t]; if (b && b.k === 'c'){ const inside = frames.some(fr => fr.vars.some(v => { const z = size(V[v.v].t, fr); return p >= v.a && p < v.a + z; })) || [...globs].some(([v, a]) => p >= a && p < a + T[V[v].t].z); if (!inside && ok(p, 1)){ const w = text(p); if (w !== null) x.lit = w; } } continue; }
      x.in = h.id; const b = T[t]; if (b && (h.t === undefined || !h.sure && b.z > T[h.t].z) && b.z && b.k !== 'u'){ const off = (p - h.a) % b.z; if (h.t === undefined || off + b.z <= h.n){ h.t = t; h.off = off; } } if (!done.has(h) && h.t !== undefined){ done.add(h); out.h.push(block(h)); } }
    for (const h of heap.values()) if (!done.has(h) && h.t !== undefined && !h.del){ const y = block(h); y.lost = 1; out.h.push(y); }
    out.h.sort((a, b) => a.id - b.id); void top; void s; return out;
  }
  function block(h){ const o = T[h.t], z = o.z || 1, off = h.off || 0, c = Math.floor((h.n - off) / z), x = h.arr || c > 1 || c === 0 ? {n: '', t: `${o.n}[${c}]`, a: h.a + off, k: 'a', len: c, z: c * z, c: Array.from({length: Math.min(c, 100)}, (_, i) => node(String(i), h.t, h.a + off + i * z, null, 1))} : node('', h.t, h.a + off, null); x.id = h.id; if (h.del) x.del = 1; return x; }
  let ids = 0;
  return {
    enter(fn){ frames.push({fn, vars: [], last: -1, at: -1, filled: new Set()}); user++; },
    leave(fn){ for (let k = frames.length - 1; k >= 0; k--) if (frames[k].fn === fn){ frames.length = k; break; } },
    var(v, a, d){ const fr = frames[frames.length - 1]; if (!fr) return; const q = V[v], t = T[q.t]; fr.vars = fr.vars.filter(x => x.v !== v); fr.vars.push({v, a, d}); if (!q.a && !d && !q.h && !fr.filled.has(v)){ fr.filled.add(v); look(); const z = size(q.t, fr); if (t && ok(a, z) && z < 1e6) B.fill(0xCC, a, a + z); } },
    glob(v, a){ globs.set(v, a); },
    line(i){ const s = S[i]; let k = frames.length - 1; while (k >= 0 && frames[k].fn !== s.fn) k--; if (k < 0) return; if (k < frames.length - 1) frames.length = k + 1; /* an exception left functions behind */ const fr = frames[k]; if (fr.last === s.l + ':' + s.c + s.f) return; fr.last = s.l + ':' + s.c + s.f; fr.at = i; fr.news = 0;
      fr.vars = fr.vars.filter(x => !V[x.v].b || s.b.includes(V[x.v].b)); if (++n > limit) return emit(null); emit(picture(i)); },
    heap(a, z){ if (z === -1){ const h = heap.get(a); if (h) h.del = 1; return; } const fr = frames[frames.length - 1]; if (!fr || fr.at < 0) return; for (const [k, h] of heap) if (h.del && a < h.a + h.n && a + z > h.a) heap.delete(k); const h = {a, n: z, id: ++ids}, m = [...S[fr.at].x.matchAll(/\bnew\s+(?:\([^)]*\)\s*)?((?:unsigned\s+|signed\s+|long\s+|short\s+|struct\s+|class\s+)*[A-Za-z_]\w*)\s*(\*+)?\s*(\[)?/g)][fr.news || 0]; if (m){ fr.news = (fr.news || 0) + 1; const name = m[1].replace(/^(?:struct|class)\s+/, '').replace(/\s+/g, ' ') + (m[2] || ''), t = byName.get(name), o = T[t]; if (m[3]) h.arr = 1; if (o && o.z && (h.arr ? z % o.z <= 16 : z === o.z)){ h.t = t; h.off = h.arr ? z % o.z : 0; if (h.arr && o.k === 'o' && !h.off && z > o.z && F.some(f => f.n === `${o.n}::~${o.n}`)) h.off = 4; /* an array of objects with a destructor starts with its length */ h.sure = 1; } } heap.set(a, h); },
    picture: () => frames.length && frames[frames.length - 1].at >= 0 ? picture(frames[frames.length - 1].at) : null, get n(){ return n; }
  };
}
const X = {segs, weave, watch, LIMIT};
if (typeof module !== 'undefined' && module.exports) module.exports = X; else root.EC.codetrace = X;
})(typeof window !== 'undefined' ? window : globalThis);
