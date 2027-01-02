/* The terminal of the Coding screen: program text with the usual control codes, drawn as rows of plain text (never markup).
   It knows new lines, \r, \b, tabs, colours, moving the cursor, clearing the screen or a line, and saving the place of the cursor.
   EC.codeterm(host, {rows: 30, place(text) → [pieces | nodes]}) → {write(text, kind), line(text, kind), clear(), begin(), node(element), ask(form | null), text, screen} */
(function(root){
'use strict';
const H0 = 30, MAX = 4000, MARK = /\p{M}|[\u200d\ufe0e\ufe0f]/u;
/* the screen itself, without a page: rows of cells {c: characters, a: styles} */
function model(){
  const T = {rows: [], r: 0, c: 0, base: 0, H: H0, sgr: '', full: false, dirty: new Set(), cut: 0, show: true, W: 0, hard: false}; let carry = '', keep = [0, 0], S = fresh();
  function fresh(){ return {f: '', b: '', x: ''}; }
  const row = r => { while (T.rows.length <= r){ T.rows.push({c: [], a: []}); T.dirty.add(T.rows[T.rows.length - 1]); } return T.rows[r]; };
  const down = () => { T.r++; T.c = 0; row(T.r); if (T.r - T.base >= T.H) T.base = T.r - T.H + 1; if (T.rows.length > MAX){ const n = T.rows.length - MAX; T.rows.splice(0, n); T.r -= n; T.base = Math.max(0, T.base - n); T.cut += n; } };
  const cell = (ch, k) => { if (T.W && T.c >= T.W && (T.full || T.hard)) down(); const R = row(T.r); while (R.c.length < T.c){ R.c.push(' '); R.a.push(''); } R.c[T.c] = ch; R.a[T.c] = k + (T.sgr ? '|' + T.sgr : ''); T.c++; T.dirty.add(R); };
  const wipe = (R, a, b) => { if (!R) return; if (b >= R.c.length){ R.c.length = Math.min(a, R.c.length); R.a.length = R.c.length; } else for (let i = a; i <= b; i++){ R.c[i] = ' '; R.a[i] = ''; } T.dirty.add(R); };
  const go = (r, c) => { r = Math.max(0, Math.min(199, r)); T.full = true; if (r >= T.H) T.H = r + 1; T.r = T.base + r; T.c = Math.max(0, Math.min(999, c)); row(T.r); };
  const pal = (P, i) => { if (P[i + 1] === 5){ const n = P[i + 2] & 255; if (n < 16) return [String(n), 2]; const v = x => x ? 55 + x * 40 : 0, m = n - 16; return [n > 231 ? `rgb(${Array(3).fill(8 + (n - 232) * 10)})` : `rgb(${v(m / 36 | 0)},${v((m / 6 | 0) % 6)},${v(m % 6)})`, 2]; } if (P[i + 1] === 2) return [`rgb(${P[i + 2] & 255},${P[i + 3] & 255},${P[i + 4] & 255})`, 4]; return ['', 0]; };
  const paint = P => { for (let i = 0; i < P.length; i++){ const n = P[i]; if (n === 0) S = fresh(); else if (n === 1 || n === 3 || n === 4 || n === 7) S.x = S.x.replace(String(n), '') + n; else if (n === 22) S.x = S.x.replace('1', ''); else if (n === 24) S.x = S.x.replace('4', ''); else if (n === 27) S.x = S.x.replace('7', ''); else if (n >= 30 && n <= 37) S.f = String(n - 30); else if (n >= 90 && n <= 97) S.f = String(n - 82); else if (n === 39) S.f = ''; else if (n >= 40 && n <= 47) S.b = String(n - 40); else if (n >= 100 && n <= 107) S.b = String(n - 92); else if (n === 49) S.b = ''; else if (n === 38 || n === 48){ const [v, k] = pal(P, i); S[n === 38 ? 'f' : 'b'] = v; i += k; } } T.sgr = S.f || S.b || S.x ? `${S.f};${S.b};${S.x}` : ''; };
  function csi(q, a, z){
    const P = a === '' ? [] : a.split(/[;:]/).map(x => Math.min(9999, +x || 0)), n = Math.max(1, P[0] || 1), R = T.rows[T.r], y = T.r - T.base;
    if (q){ if (P[0] === 25) T.show = z === 'h'; if ((P[0] === 1049 || P[0] === 47) && z === 'h') all(); return; }
    if (z === 'm') paint(P.length ? P : [0]); else if (z === 'H' || z === 'f') go((P[0] || 1) - 1, (P[1] || 1) - 1); else if (z === 'A') go(y - n, T.c); else if (z === 'B') go(y + n, T.c); else if (z === 'C') T.c += n; else if (z === 'D') T.c = Math.max(0, T.c - n);
    else if (z === 'E') go(y + n, 0); else if (z === 'F') go(y - n, 0); else if (z === 'G') T.c = n - 1; else if (z === 'd') go(n - 1, T.c); else if (z === 's') keep = [y, T.c]; else if (z === 'u') go(keep[0], keep[1]);
    else if (z === 'K') P[0] === 1 ? wipe(R, 0, T.c) : wipe(R, P[0] === 2 ? 0 : T.c, Infinity); else if (z === 'X') wipe(R, T.c, T.c + n - 1);
    else if (z === 'J'){ if (P[0] >= 2) all(); else if (P[0] === 1){ for (let i = T.base; i < T.r; i++) wipe(T.rows[i], 0, Infinity); wipe(R, 0, T.c); } else { wipe(R, T.c, Infinity); T.rows.length = Math.min(T.rows.length, T.r + 1); } }
  }
  /* clearing the screen drops what is above it as well, as a Windows console does */
  function all(){ const y = T.r - T.base; T.rows.length = 0; T.base = 0; T.r = y; T.full = true; T.dirty.clear(); row(y); }
  T.write = (s, k) => {
    s = carry + s; carry = ''; let i = 0; const n = s.length;
    while (i < n){ const ch = s[i], c = s.charCodeAt(i);
      if (c === 27){ const m = /^\x1b(?:\[([?>=]?)([\d;:]*)[ -/]*([@-~])|\][^\x07\x1b]*(?:\x07|\x1b\\)|[()#][\s\S]|([^[\]()#]))/.exec(s.slice(i, i + 200)); if (!m){ if (n - i < 200){ carry = s.slice(i); return; } i++; continue; } if (m[3]) csi(m[1], m[2], m[3]); else if (m[4] === '7') keep = [T.r - T.base, T.c]; else if (m[4] === '8') go(keep[0], keep[1]); else if (m[4] === 'c'){ all(); T.r = T.c = 0; } i += m[0].length; continue; }
      if (c === 10) down(); else if (c === 13) T.c = 0; else if (c === 8) T.c = Math.max(0, T.c - 1); else if (c === 9){ const e = (T.c >> 3) + 1 << 3; while (T.c < e) cell(' ', k); } else if (c === 12) all(); else if (c === 0 && T.full) cell(' ', k); else if (c >= 32 && c !== 127){
        const g = c >= 0xD800 && c < 0xDC00 && i + 1 < n ? ch + s[++i] : ch; if (c > 0x2FF && MARK.test(g) && T.c > 0 && T.rows[T.r].c[T.c - 1]){ T.rows[T.r].c[T.c - 1] += g; T.dirty.add(T.rows[T.r]); } else cell(g, k); }
      i++; } };
  /* a new program: its screen starts on a line of its own, with ordinary colours */
  T.begin = o => { T.W = o && o.cols || 0; T.hard = !!(o && o.hard); S = fresh(); T.sgr = ''; carry = ''; T.H = H0; T.full = false; T.show = true; row(T.r); if (T.rows[T.r].c.length) down(); T.base = T.r; };
  T.reset = () => { T.rows.length = 0; T.dirty.clear(); T.r = T.c = T.base = T.cut = 0; T.H = H0; T.full = false; S = fresh(); T.sgr = ''; carry = ''; };
  T.plain = () => { S = fresh(); T.sgr = ''; carry = ''; if (T.full) T.r = Math.max(T.r, T.rows.length - 1); if (T.rows[T.r] && T.rows[T.r].c.length) down(); };
  T.textOf = R => R.c.join(''); T.text = () => T.rows.map(T.textOf).join('\n'); T.row = row; return T;
}
if (typeof module !== 'undefined' && module.exports){ module.exports = {model}; return; }

const CLS = {out: '', err: 'err', in: 'cdi', hint: 'hint', ok: 'cdok'};
root.EC.codeterm = (host, o = {}) => {
  const M = model(); let form = null, at = null;
  const span = (t, a) => { const [k, g] = a.split('|'), e = document.createElement('span'); if (k && k !== 'out') e.dataset.k = k; let c = CLS[k] || ''; if (g){ const [f, b, x] = g.split(';'); if (f) f[0] === 'r' ? e.style.color = f : c += ` tf${f}`; if (b) b[0] === 'r' ? e.style.background = b : c += ` tb${b}`; for (const q of x) c += ` tx${q}`; } if (c) e.className = c.trim(); if (k === 'err' && o.place) e.append(...o.place(t)); else e.textContent = t; return e; };
  const draw = R => { if (R.node) return; if (!R.el){ R.el = document.createElement('div'); R.el.className = 'tr'; } const L = []; let i = 0; while (i < R.c.length){ let j = i + 1; while (j < R.c.length && R.a[j] === R.a[i]) j++; L.push(!R.a[i] || R.a[i] === 'out' ? document.createTextNode(R.c.slice(i, j).join('')) : span(R.c.slice(i, j).join(''), R.a[i])); i = j; } const ask = form && at === R; if (!ask) L.push(document.createTextNode('\n')); R.el.replaceChildren(...L, ...(ask ? [form] : [])); };
  const paint = () => { const far = host.scrollHeight - host.scrollTop - host.clientHeight > 60; for (const R of M.dirty) if (!R.gone) draw(R); M.dirty.clear();
    const E = M.rows.filter(R => R.el).map(R => R.el), K = host.children; if (K.length !== E.length || K[0] !== E[0] || K[K.length - 1] !== E[E.length - 1]){ const S = new Set(E); [...K].forEach(e => { if (!S.has(e)) e.remove(); }); E.forEach((e, i) => { if (K[i] !== e) host.insertBefore(e, K[i] || null); }); }
    const was = host.classList.contains('full'); host.classList.toggle('full', M.full); if (M.full && !was) fit(); if (!far || M.full) host.scrollTop = host.scrollHeight; };
  /* a screen of 80 places is drawn so that all 80 are seen: the letters get smaller when the panel is narrow */
  const fit = () => { if (!M.full || !M.W){ host.style.removeProperty('--tf'); return; } const e = document.createElement('span'); e.textContent = 'M'.repeat(50); e.style.cssText = 'position:absolute;visibility:hidden;white-space:pre'; host.append(e); const w = e.getBoundingClientRect().width / 50, C = getComputedStyle(host), f = parseFloat(C.fontSize), room = host.clientWidth - parseFloat(C.paddingLeft) - parseFloat(C.paddingRight) - 1; e.remove(); if (w > 0 && room > 0) host.style.setProperty('--tf', `${Math.max(7, Math.min(f, Math.floor(room / (w * M.W) * f * 20) / 20))}px`); };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (M.full) fit(); }).observe(host);
  const T = {
    write(s, k = 'out'){ M.write(String(s), k); paint(); },
    line(s, k = 'hint'){ M.plain(); String(s).split('\n').forEach(l => { M.write(l.replace(/\x1b/g, ''), k); M.write('\n', k); }); paint(); },
    clear(){ T.ask(null); M.reset(); host.replaceChildren(); host.classList.remove('full'); host.style.removeProperty('--tf'); }, begin(o){ M.begin(o); paint(); },
    node(e){ M.plain(); const R = M.row(M.r); R.node = true; R.el = document.createElement('div'); R.el.className = 'tr'; R.el.append(e); M.write('\n', 'out'); paint(); },
    /* the place where an answer is typed: a field at the end of the line with the question */
    ask(f){ if (f){ f._home = f._home || f.parentNode; form = f; at = M.row(M.r); M.dirty.add(at); f.hidden = false; paint(); host.scrollTop = host.scrollHeight; } else if (form){ const R = at, g = form; form = at = null; g.hidden = true; g._home ? g._home.append(g) : g.remove(); if (R){ M.dirty.add(R); paint(); } } },
    get text(){ return M.text(); }, get full(){ return M.full; }, get cursor(){ return M.show; }, model: M};
  return T;
};
})(typeof window !== 'undefined' ? window : globalThis);
