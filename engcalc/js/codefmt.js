/* Tidying programs for the Coding screen (no DOM): spaces, lines and indentation of Python, JavaScript, C, C++, Java and C#.
   EC.codefmt(blankPy) → {formatC(D, X, indent), formatPy}; the letters of the program never change. */
(function(root){
'use strict';
const make = blankPy => {
/* ---------- tidying: spaces, lines and indentation. The letters of the program never change: when they would, the text is given back as it was ---------- */
/* the same marks and words in the same order; what stands in strings and comments is compared letter by letter */
const TOK = /[A-Za-z_$\u0080-\uffff][\w$\u0080-\uffff]*|\.?\d(?:[\w.]|(?<=[eEpP])[-+])*|>>>=|<<=|>>=|\*\*=|\/\/=|\.\.\.|===|!==|<=>|&&=|\|\|=|\?\?=|->|=>|:=|::|\?\.|\?\?|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||\*\*|\/\/|[-+*\/%&|^]=|\S/g;
const parts = (t, blank) => { const b = blank(t); let code = '', lit = ''; for (let i = 0; i < t.length; i++) if (b[i] === t[i] && t[i] !== '\u0001') code += t[i]; else { if (!i || b[i - 1] === t[i - 1]) code += ' \u0002 '; lit += t[i]; } return [(code.match(TOK) || []).join(' '), lit.replace(/[ \t]+(?=\n|$)/g, '')]; };
const same = (a, b, blank) => { const x = parts(a, blank), y = parts(b, blank); return x[0] === y[0] && x[1] === y[1] ? b : a; };
/* the code between strings and comments, piece by piece; f(code, before, after) */
const OP = /\s*(>>>=|<<=|>>=|===|!==|\*\*=|&&=|\|\|=|\?\?=|==|!=|<=>|<=|>=|=>|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|&&|\|\||<<|=)\s*/g, UN = /(?:^|[-+*\/%=<>!&|^~?:,;([{]|\b(?:return|case|throw|else|in|of|and|or|not|if|elif|while|yield|await|print|lambda|is|typeof|new|delete|assert))\s*$/;
function plusMinus(s, py){ let o = ''; for (let i = 0; i < s.length; i++){ const c = s[i], n = s[i + 1]; if ('+-/%*'.includes(c)){ if (n === c || s[i - 1] === c || n === '=' || c === '-' && n === '>' || c !== '+' && c !== '-' && !py && c === '*' && !/\d\s*$/.test(o) && !/^\s*\d/.test(s.slice(i + 1)) || /\d[eE]$/.test(o) && /(?:^|[^\w])[\d.]+[eE]$/.test(o)){ o += c; continue; } if (UN.test(o) || !o.trim()){ o += c; if (c !== '/' && c !== '%') while (s[i + 1] === ' ' && s.slice(i + 1).trimStart()[0] !== c) i++; continue; } while (s[i + 1] === ' ') i++; if (i + 1 >= s.length){ o = o.trimEnd() + ' ' + c; continue; } o = o.trimEnd() + ' ' + c + ' '; } else o += c; } return o; }
/* one line of a language with braces: b is the same line with strings and comments blanked */
function tidyC(l, b, D){
  const lead = /^\s*/.exec(l)[0]; if (D.include && /^\s*#/.test(l)) return l.replace(/^(\s*#\s*include)\s*(?=[<"])/, '$1 '); const H = []; let code = '', i = lead.length;   // strings and comments stand aside as \u0002
  while (i < l.length){ if (b[i] === l[i] && l[i] !== '\u0001'){ code += l[i++]; continue; } let j = i; if (b[i] === ' '){ const e = l.startsWith('//', i) ? -1 : l.indexOf('*/', i); j = e < 0 ? l.length : e + 2; } else while (j < l.length && b[j] !== l[j]) j++; const c = l.slice(i, j); H.push(c); code += b[i] === ' ' ? '\u0003' : '\u0002'; i = j; }
  const tail = /\s*\u0003\s*$/.exec(code), end = tail ? (tail.index && /^\u0003/.test(tail[0]) ? ' ' : '') + tail[0].trimEnd() : ''; let c = tail ? code.slice(0, tail.index) : code;
  c = c.replace(/[ \t]+/g, ' ').replace(/ ?, ?(?=\S)/g, ', ').replace(/ +([,;])/g, '$1').replace(/;(?=[^\s;)])/g, '; ').replace(/\( +/g, '(').replace(/ +\)/g, ')').replace(/\b(if|for|while|switch|catch|foreach)\(/g, '$1 (').replace(/\)\{/g, ') {').replace(/\b(else|do|try|finally)\{/g, '$1 {').replace(/\}(else|catch|finally|while)\b/g, '} $1');
  if (!/\boperator\s*\W/.test(c)) c = c.replace(OP, (m, o, k, s) => { const p = s[k - 1] || '', q = s[k + m.length] || ''; if (o === '&&' && !/^\s/.test(m) && /(?:auto|>|\b[A-Z]\w*)$/.test(s.slice(0, k))) return m; if (o === '=' && (p === '[' || q === ']')) return m; if (!s.slice(0, k).trim()) return m.trim() + ' '; return ` ${o}${q ? ' ' : ''}`; });
  if (/\b(?:if|while|for|return)\b/.test(c)){ const lt = /[^<\s-]\s*<\s*[^<=\s]/.test(c), gt = /[^->=\s]\s*>\s*[^>=\s]/.test(c); if (lt !== gt) c = c.replace(/([\w)\]\u0002])\s*([<>])\s*(?=[\w(\u0002-])/g, '$1 $2 '); }
  c = c.replace(/^(\s*(?:(?:public|private|protected|static|final|abstract|sealed|typedef|export)\s+)*(?:struct|class|enum|interface|union|namespace|record)\b[^{;=]*[^\s{;=])\{/, '$1 {').replace(/\](?=[A-Za-z_])/g, '] ').replace(/([\w>]<[\w:, *&<>\[\]]*>)(?=[A-Za-z_])/g, '$1 ').replace(/\b(for|foreach) \(([^;:?]*[^;:?\s])\s*:\s*(?=[^:;]*$)/, '$1 ($2 : ');
  c = c.replace(/([\w)\]])<([\w.]+)(?=\s*(?:&&|\|\||;|\)|\?))/g, '$1 < $2'); if (/&&|\|\|/.test(c) && !/\w<\w/.test(c)) c = c.replace(/([\w)\]])\s*>\s*(?=[\w(])/g, '$1 > ');
  { const m = /^(?:\}?\s*else )?(?:if|while|for) \(/.exec(c.trimStart()); if (m){ let k = c.length - c.trimStart().length + m[0].length, d = 1; while (k < c.length && d){ if (c[k] === '(') d++; if (c[k] === ')') d--; k++; } if (!d && /[\w(*+-]/.test(c[k] || '')) c = c.slice(0, k) + ' ' + c.slice(k); } }
  if (!D.js) c = c.replace(/^(\s*(?:class|struct|enum)\s+\w+)\s*:\s*(?=\w)/, '$1 : ');
  if (D.js) c = c.replace(/([{,]\s*(?:\w+|\u0002)):(?=[^\s:])/g, '$1: '); if (!/^\s*case\b/.test(c)) c = c.replace(/([\w)\]\u0002])\s*\?\s*([^?:.;{}\s](?:[^?:;{}]*[^?:;{}\s])?)\s*:(?!:)\s*(?=[^\s])/g, '$1 ? $2 : ');
  c = plusMinus(c, false); let n = 0; return lead + (c + end).replace(/[\u0002\u0003]/g, () => H[n++]);
}
/* several statements on one line get a line each */
function breakC(t, D){
  const B = D.blank(t); let o = '', par = 0; const T = t.length, eol = i => { let j = i; while (t[j] === ' ' || t[j] === '\t') j++; return j; }, st = [];
  const line = i => { const a = t.lastIndexOf('\n', i - 1) + 1, z = t.indexOf('\n', i), e = z < 0 ? T : z, b = B.slice(a, e); if (D.include && (/^\s*#/.test(b) || /\\\s*$/.test(t.slice(Math.max(0, a - 3), Math.max(0, a - 1))) || /\\$/.test(b.trimEnd()))) return false; return (b.match(/;/g) || []).length > 1 && !/^\s*for\b[^{]*$/.test(b) && /[{}]|;\s*[^\s;})]/.test(b.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '')) || b.trimEnd().length > 100; };
  const cut = i => { let j = i; while (j < T && (t[j] === ' ' || t[j] === '\t')) j++; if (j >= T || t[j] === '\n' || /^(?:\/\/|\/\*)/.test(t.slice(j, j + 2))) return -1; return j; };
  let L = false; for (let i = 0; i < T; i++){ const c = t[i], b = B[i]; if (i === 0 || t[i - 1] === '\n') L = line(i); if (b !== c){ o += c; continue; } if (b === '(' || b === '[') par++; if (b === ')' || b === ']') par = Math.max(0, par - 1);
    if (b === '{'){ let d = 0, k = i, sc = false; for (; k < T; k++){ if (B[k] === '{') d++; if (B[k] === '}' && !--d) break; if (B[k] === ';' || B[k] === '{' && k > i) sc = sc || B[k] === ';'; } st.push(sc && !par); }
    if (b === '}' && L && st[st.length - 1] && /\S/.test(o.slice(o.lastIndexOf('\n') + 1))) o = o.trimEnd() + '\n'; const stm = b === '}' ? st.pop() : false; o += c;
    if (!L || par || t[i + 1] === undefined) continue; if (b === ':' && t[i + 1] !== ':' && t[i - 1] !== ':' && /(?:^|\n)\s*(?:case\b[^:?]*|default\s*|(?:public|private|protected)\s*):$/.test(o)){ const j = cut(i + 1); if (j > 0 && B[j] !== '{'){ o += '\n'; i = j - 1; } continue; } const j = cut(i + 1); if (j < 0) continue; if (b === ';' || b === '{' && st[st.length - 1] || b === '}' && stm && !/^(?:[;,)\]]|(?:else|catch|finally|while)\b|\w+\s*[;,=])/.test(B.slice(j))){ o += '\n'; i = j - 1; } }
  return o;
}
/* JavaScript: also whole templates and regular expressions stand aside */
function scanJs(t){ let b = '', i = 0; const T = t.length, take = (n, m) => { for (let k = 0; k < n && i < T; k++, i++) b += t[i] === '\n' ? '\n' : m; };
  const tpl = () => { take(1, '\u0001'); while (i < T && t[i] !== '`'){ if (t[i] === '\\') take(2, '\u0001'); else if (t[i] === '$' && t[i + 1] === '{'){ let d = 0; do { if (t[i] === '{') d++; if (t[i] === '}') d--; if (t[i] === '`') tpl(); else take(1, '\u0001'); } while (i < T && (d || t[i - 1] === '$')); } else take(1, '\u0001'); } take(1, '\u0001'); };
  while (i < T){ const c = t[i]; if (c === '/' && t[i + 1] === '/'){ while (i < T && t[i] !== '\n') take(1, ' '); continue; } if (c === '/' && t[i + 1] === '*'){ const e = t.indexOf('*/', i + 2); take((e < 0 ? T : e + 2) - i, ' '); continue; } if (c === '`'){ tpl(); continue; }
    if (c === '"' || c === "'"){ take(1, '\u0001'); while (i < T && t[i] !== c && t[i] !== '\n') take(t[i] === '\\' ? 2 : 1, '\u0001'); if (t[i] === c) take(1, '\u0001'); continue; }
    if (c === '/'){ const p = b.trimEnd(), w = /[\w$]+$/.exec(p); if (!p || /[^\w$)\]}\u0001]$/.test(p) || w && /^(?:return|typeof|case|in|of|delete|void|throw|new|do|else|yield|await)$/.test(w[0]) || /[)}]$/.test(p) && /^\/(?:[^\/\\\n*]|\\.)+\/[gimsuyvd]*\s*[.;,)]/.test(t.slice(i)) && !/^\/\s/.test(t.slice(i))){ take(1, '\u0001'); let q = false; while (i < T && t[i] !== '\n' && (q || t[i] !== '/')){ if (t[i] === '[') q = true; if (t[i] === ']') q = false; take(t[i] === '\\' ? 2 : 1, '\u0001'); } take(1, '\u0001'); while (/[a-z]/.test(t[i] || '')) take(1, '\u0001'); continue; } }
    b += c; i++; } return b; }
const formatC = (D0, X, indent) => t => { const D = D0.js ? Object.assign({}, D0, {blank: scanJs}) : D0; try { let s = breakC(t, D); for (let k = 0; k < 2; k++){ const B = D.blank(s).split('\n'); s = s.split('\n').map((l, i, A) => i && D.include && /\\$/.test(A[i - 1]) || /^\s*\u0001/.test(B[i]) && i && /\u0001$/.test(B[i - 1]) ? l : tidyC(l, B[i], D)).join('\n'); s = indent(s); } return same(t, s, D.blank); } catch (e){ return t; } };
/* strings and comments of Python blanked, and for each line whether it starts inside a string */
function scanPy(t){ let b = '', i = 0; const open = [false]; const T = t.length; while (i < T){ const c = t[i]; if (c === '#'){ while (i < T && t[i] !== '\n'){ b += ' '; i++; } continue; } if (c === '"' || c === "'"){ const q = t.startsWith(c.repeat(3), i) ? c.repeat(3) : c; b += '\u0001'.repeat(q.length); i += q.length; while (i < T){ if (t.startsWith(q, i)){ b += '\u0001'.repeat(q.length); i += q.length; break; } if (t[i] === '\n'){ if (q.length === 1 && t[i - 1] !== '\\') break; b += '\n'; open.push(true); i++; continue; } if (t[i] === '\\' && i + 1 < T && t[i + 1] !== '\n'){ b += '\u0001\u0001'; i += 2; continue; } b += '\u0001'; i++; } continue; } if (c === '\n') open.push(false); b += c; i++; } return {b, open}; }
function formatPy(t){
  formatPy.line = 0;
  try {
    const src = t.replace(/\r\n?/g, '\n'), Z = scanPy(src), L = src.split('\n'), B = Z.b.split('\n'), out = [], lev = [0]; let st = [], shift = 0, cont = false;
    const KW = /\b(?:if|elif|while|for|in|not|and|or|return|print|assert|with|lambda|is|yield|del|raise|from|import|except|else|as|await|case|match)$/;
    for (let i = 0; i < L.length; i++){ const l = L[i], b = B[i]; if (Z.open[i] && Z.open[i + 1] && !/[^\u0001]/.test(b)){ out.push(l); continue; } if (Z.open[i]){ out.push(Z.open[i + 1] ? l : l.trimEnd()); for (const ch of b) if ('([{'.includes(ch)) st.push({c: ch}); else if (')]}'.includes(ch)) st.pop(); cont = /\\$/.test(b); continue; }
      if (!l.trim()){ out.push(''); continue; } const w = /^[ \t]*/.exec(l)[0].replace(/\t/g, '    ').length, com = !b.trim(); let ind;
      if (st.length || cont) ind = Math.max(0, w + shift); else if (com){ let k = i + 1; while (k < L.length && !B[k].trim()) k++; const nx = k < L.length ? /^[ \t]*/.exec(L[k])[0].replace(/\t/g, '    ').length : 0; let n = lev.filter(x => x < Math.min(w, Math.max(nx, w))).length; ind = lev.includes(w) ? lev.indexOf(w) * 4 : n * 4; }
      else { if (w > lev[lev.length - 1]) lev.push(w); else { while (lev[lev.length - 1] > w) lev.pop(); if (lev[lev.length - 1] !== w){ formatPy.line = i + 1; return t; } } ind = (lev.length - 1) * 4; shift = ind - w; }
      const x = l.trimStart(), y = b.slice(l.length - x.length), H = []; let c = '', p = 0; while (p < x.length){ if (y[p] === x[p] && x[p] !== '\u0001'){ c += x[p++]; continue; } let q = p; while (q < x.length && y[q] !== x[q]) q++; const cm = x[p] === '#'; H.push(x.slice(p, cm ? x.length : q)); c += cm ? '\u0003' : '\u0002'; p = cm ? x.length : q; }
      // spaces, with the bracket each mark is in
      let o = ''; const top = () => st[st.length - 1], sp = () => { o = o.trimEnd(); }; let colon = 0; for (let k = 0; k < c.length; k++){ const ch = c[k], r = c.slice(k), T = top(), m = /^(\*\*=|\/\/=|>>=|<<=|:=|->|==|!=|<=|>=|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|@=|\*\*|\/\/|<<|>>|[-+*\/%=<>@&|^])/.exec(r);
        if (ch === ' ' || ch === '\t'){ if (!/[\s([{]$/.test(o) && o) o += ' '; continue; }
        if (ch === '\u0003'){ const g = /[ \t]*$/.exec(c.slice(0, k))[0].length; sp(); o += (o ? ' '.repeat(Math.max(2, g)) : '') + ch; continue; }
        if ('([{'.includes(ch)){ if (ch !== '{' && /[\w)\]\u0002] $/.test(o) && !KW.test(o.trimEnd()) && !/[,=]\s*$/.test(o)) sp(); st.push({c: ch, call: ch === '(' && /[\w)\]]$/.test(o) && !KW.test(o), def: ch === '(' && /^\s*(?:async\s+)?def\s+\w+$/.test(o), an: false}); o += ch; continue; }
        if (')]}'.includes(ch)){ if (!/,\s*$/.test(o) || ch !== ')') sp(); else sp(); st.pop(); o += ch; continue; }
        if (ch === ',' || ch === ';'){ sp(); o += ch; if (T) T.an = false; while (c[k + 1] === ' ') k++; if (k + 1 < c.length && !/[)\]}]/.test(c[k + 1])) o += ' '; continue; }
        if (ch === ':' && !(m && m[0] === ':=')){ if (T && T.c === '['){ o += ch; continue; } sp(); o += ch; if (T) T.an = T.def; while (c[k + 1] === ' ') k++; if (k + 1 < c.length && c[k + 1] !== '\u0003') o += ' '; continue; }
        if (m){ const s = m[0], un = /^[-+*]$|^\*\*$/.test(s) && (UN.test(o) || KW.test(o.trimEnd()) || !o.trim()); k += s.length - 1; const skip = () => { while (c[k + 1] === ' ') k++; }; if (/\d[eE]$/.test(o) && /(?:^|[^\w])[\d.]+[eE]$/.test(o) && /^[-+]$/.test(s) || s === '@' && !o.trim()){ o += s; continue; } if (!o.trim()){ o = s; continue; } if (un){ o += s; skip(); continue; } if (s === '**'){ sp(); o += c[k - 2] === ' ' ? ' ** ' : '**'; skip(); continue; } if (s === '=' && (T && T.c === '(' && !T.an || /\blambda\b[^:]*$/.test(o))){ sp(); o += s; skip(); continue; } if (T && T.c === '[' && /^[-+*\/]$/.test(s) && /\w$/.test(o) && /\w/.test(c[k + 1] || '') && /:/.test(o.slice(o.lastIndexOf('[')))){ o += s; continue; } sp(); o += ` ${s} `; skip(); if (k + 1 >= c.length) sp(); continue; }
        o += ch; }
      let n = 0; const full = o.trimEnd().replace(/[\u0002\u0003]/g, () => H[n++]); out.push(' '.repeat(ind) + full); cont = /\\$/.test(b); }
    // two empty lines round a function or class at the left edge, no more than two anywhere
    const R = []; out.forEach((l, i) => { const def = /^(?:@|def |class |async def )/.test(l) , held = Z.open[i], prev = R.length ? R[R.length - 1] : null; if (held) { R.push(l); return; } if (def && R.some(z => z)){ let k = R.length; while (k && /^(?:#|@)/.test(R[k - 1])) k--; if (k === R.length || R[k] === undefined || !/^@/.test(R[k] || '')){ let e = k; while (e && !R[e - 1]) e--; if (e) R.splice(e, k - e, '', ''); } } else if (l && /^\S/.test(l) && !/^[)\]}#]/.test(l) && prev !== null){ let e = R.length; while (e && !R[e - 1]) e--; let q = e - 1; while (q >= 0 && (/^[\s)\]}]/.test(R[q]) || !R[q])) q--; if (e && /^\s/.test(R[e - 1]) && /^(?:def |class |async def )/.test(R[q] || '')) R.splice(e, R.length - e, '', ''); } if (!l && R.length > 1 && !R[R.length - 1] && !R[R.length - 2]) return; R.push(l); });
    return same(src, R.join('\n'), x => scanPy(x).b) === src ? t : R.join('\n');
  } catch (e){ return t; }
}
/* again until nothing moves, so a second press changes nothing */
const settle = f => t => { for (let k = 0; k < 4; k++){ const s = f(t); if (s === t) break; t = s; } return t; };
return {formatC: (...a) => settle(formatC(...a)), formatPy: settle(formatPy), /* the line whose indentation fits nothing above it, or 0 */ badLine: () => formatPy.line}; };
if (typeof module === 'object' && module.exports) module.exports = make; else (root.EC = root.EC || {}).codefmt = make;
})(typeof window !== 'undefined' ? window : globalThis);
