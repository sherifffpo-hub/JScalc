/* Answers with a division show it as a real fraction: the top, a line, the bottom (½ written as 1 over 2).
   fracHTML(text) turns "x = (3+√5)/2" into HTML with stacked fractions; fracify(el) does it to the text of an element
   that is already on the page. Units stay on one line ("9.8 m/s^2").
   stepHTML(html) lays out one line of working: every "=" of a chain, every new statement on a line of its own, fractions
   stacked, tags kept. Both are the site's rule for all answers; they run by themselves on every solution shown on the page.
   No DOM needed for fracHTML and stepHTML (tested in Node). */
(function(root, factory){
  const F = factory();
  if (typeof module === 'object' && module.exports) module.exports = F;
  else { root.EC = root.EC || {}; root.EC.frac = F; }
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// what can be the top or the bottom of a fraction without brackets: numbers, names, π, √, powers
const OP = /[0-9A-Za-z²³¹µ°ℓℛ∂ΩÅͰ-Ͽ̀-ͯ⁰-₟ʰ-˿ᴬ-ᶿⱼ√∛∞.^_′″'!\uE000-\uF8FF]/;
const ALPHA = /^[A-Za-zµ°ΩÅͰ-Ͽ]+$/;
const NUMLIKE = /[0-9)\]]$/;

// units: N/mm², rad/s, kJ/mol … stay on one line
const UT = '(?:[GMkhdcmµunp]?(?:m|g|s|N|Pa|J|W|V|A|VA|Ω|F|H|C|K|Hz|mol|L|bar|rad|eV|B|S|T|Wh|bit)|°C|°|°F|min|h|hr|day|days|year|years|yr|rev|cycle|cycles|turn|step|rpm|deg|in|ft|lb|psi|ksi|lbf|kgf|tooth|pole|line|sample|samples|at|cell|atoms?|part|px)', UNIT = new RegExp(`^${UT}(?:(?:\\^?[−-]?\\d)|[²³⁴⁻¹])*$`), ONE = new Set(['N/m', 'm/s', 'J/s', 'C/s', 'W/m', 'V/m', 'V/s', 'A/s', 'A/V', 'V/V', 'J/K', 'W/K', 'g/L', 'A/m']);
// words are not fractions: input/output, and/or, KCL/KVL
const FN = /^(?:sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|asin|acos|atan|arcsin|arccos|arctan|log|exp|sqrt|det|max|min|adj|rank|dim|proj|lim|abs|erf|mod|gcd|const|new|old|tot|total|out|in|eff|ref|avg|rms|ult|all|allow|area|Area|length|stress|strain|force|Force|load|change|number|sum|det A)$/, TRIG = /^(?:sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|ln|log)[²³]?$/, word = t => /^[A-Za-z]{3,}$/.test(t) && !FN.test(t) && !new RegExp(`^${UT}$`).test(t);
const FIT = /^\d*(?:H(?:[5-9]|1[0-3])\/[a-z]{1,2}(?:[4-9]|1[0-3])|[A-Z]{1,2}(?:[5-9]|1[0-3])\/h(?:[4-9]|1[0-3]))\.?$/;
const PAIR = new Set(['I/O', 'N/A', 'n/a', 'w/o', 'DC/AC', 'AC/DC', 'DC/DC', 'on/off', 'ON/OFF', 'NO/NC', 'A/D', 'D/A', 'C/T', 'TCP/IP', 'R/W', 'S/R', 'J/K', 'P/N', '24/7', 'H/W', 'S/W', '3/2-way', 'L/R']);
function fracHTML(src, map, unitOnly){
  const s = String(src), exp = t => map ? t.replace(/[\uE000-\uF8FF]/g, c => map[c.charCodeAt(0) - 0xE000].t) : t; let i = 0;
  // a sequence of pieces: {k: 'atom'|'grp'|'frac'|'sep', h: html, t: text}
  function seq(stop){
    const out = [];
    while (i < s.length){
      const c = s[i];
      if (stop && c === stop) break;
      if (c === '(' || c === '['){
        const close = c === '(' ? ')' : ']'; i++;
        const inner = seq(close); const closed = s[i] === close; if (closed) i++;
        const g = {k: 'grp', h: esc(c) + join(inner) + (closed ? esc(close) : ''), inner: join(inner), br: c, t: c + text(inner) + (closed ? close : '')};
        // f(x), sin(x), e^(x), 2(x+1): the name and its brackets are one piece
        const pv = out[out.length - 1];
        if (pv && (pv.k === 'atom' && !word(exp(pv.t)) || pv.k === 'grp')) out[out.length - 1] = {k: 'atom', h: pv.h + g.h, t: pv.t + g.t}; else out.push(g);
      } else if ((c === '/' || c === '÷') && canTop(out) && operandAhead()){
        const wide = s[i - 1] === ' ' || s[i] === '÷'; gather(out); i++; while (s[i] === ' ') i++;
        const top = out.pop();
        const bot = operand(wide);
        // 3 mm / 0.5 mm/year: a value with its unit over another one
        if (top.v && bot.k === 'atom' && NUMLIKE.test(bot.t)){ const m = /^[ \u00a0]([A-Za-zµΩ°²³⁴·\uE000-\uF8FF]+(?:\/[A-Za-zµ²³⁴\uE000-\uF8FF]+)?)(?=[\s,.;)]|$)/.exec(s.slice(i)); if (m && m[1].split(/[·\/]/).every(q => UNIT.test(exp(q)))){ i += m[0].length; bot.t += m[0]; bot.h += esc(m[0]); } }
        // 3/2i is three halves times i: the i goes after the fraction
        let tail = '';
        if (bot.k === 'atom' && /^[0-9.]+i$/.test(bot.t)){ bot.t = bot.t.slice(0, -1); bot.h = esc(bot.t); tail = 'i'; }
        out.push({k: 'frac', h: `<span class="frc" role="math" aria-label="${esc(exp(top.t))} over ${esc(exp(bot.t))}"><span class="fn">${inside(top)}</span><span class="fd">${inside(bot)}</span></span>${tail}`, t: top.t + '/' + bot.t + tail});
      } else if (OP.test(c)){
        let j = i; while (j < s.length && OP.test(s[j])) j++;
        const t = s.slice(i, j); i = j; const pv = out[out.length - 1];
        if (pv && (pv.k === 'grp' || pv.k === 'atom' && /[)\]]$/.test(pv.t))) out[out.length - 1] = {k: 'atom', h: pv.h + esc(t), t: pv.t + t}; else out.push({k: 'atom', h: esc(t), t});
      } else { out.push({k: 'sep', h: esc(c), t: c}); i++; }
    }
    return out;
  }
  const join = a => a.map(x => x.h).join(''), text = a => a.map(x => x.t).join('');
  // the inside of a fraction part: brackets that only wrap it are not shown
  const inside = x => x.k === 'grp' && (x.br === '(' || !x.t.includes(',')) ? x.inner : x.h;
  // V₁/N₂ typed with a subscript is a quantity, not a unit
  const subbed = t => !!map && [...t].some(c => c >= '\uE000' && c <= '\uF8FF' && (map[c.charCodeAt(0) - 0xE000].el || {}).tag === 'sub');
  function canTop(out){
    let k = out.length - 1, sp = false;
    while (k >= 0 && out[k].k === 'sep' && out[k].t === ' '){ k--; sp = true; }
    if (k < 0 || out[k].k === 'sep') return false;
    if (sp){ out.splice(k + 1); }
    let top = out[k]; const tt = exp(top.t), nx = ahead();
    const w2 = s[i - 1] === ' ' || k >= 0 && (() => { let q = k - 1; while (q >= 0 && out[q].t === ' ') q--; return q >= 0 && /[=≈]/.test(out[q].t); })(); const lw = t => /^[a-z]{3,}$/.test(t) && word(t); if (top.k === 'atom' && lw(tt) && nx && lw(nx) && !(() => { let q = k - 1; while (q >= 0 && out[q].t === ' ') q--; return q >= 0 && /[=≈]/.test(out[q].t); })()) { if (sp) out.push({k: 'sep', h: ' ', t: ' '}); return false; }
    if (top.k === 'atom' && !w2 && (word(tt) && !/^[A-Z]+$/.test(tt) || nx && word(nx) && !/^[A-Z]+$/.test(nx) || word(tt) && word(nx))) return sp ? (out.push({k: 'sep', h: ' ', t: ' '}), false) : false;
    // a fit such as 40 H7/p6 or J7/h6 is a name
    if (top.k === 'atom' && nx && !sp && FIT.test(tt + '/' + nx)) return false;
    if (top.k === 'atom' && nx && (PAIR.has(tt + '/' + nx) && !sp || /^\d$/.test(tt) && /^\d$/.test(nx) && /^\s?\/\s?\d(?:-way| valve|-port)/.test(s.slice(i)))) return false;
    // the unit may be a product: N·m/rad, kJ/mol·K
    if (top.k === 'atom' && UNIT.test(tt) && nx && UNIT.test(nx) && !sp && !subbed(top.t)){ let q = k - 1; while (q >= 1 && out[q].t === '·' && UNIT.test(exp(out[q - 1].t))) q -= 2; while (q >= 0 && /^[ \u00a0]$/.test(out[q].t)) q--; if (unitOnly || q >= 0 && q < k - 1 && NUMLIKE.test(exp(out[q].t)) || ONE.has(tt + '/' + nx) || tt.length + nx.length > 2 && !/^[A-Z]\/[A-Za-z]\d$/.test(tt + '/' + nx)) return false; }
    return true;
  }
  // the whole product goes on top: F·L/(A·ΔL), 500 N / 2, 3 × 4 / 5, 10 000/3
  function gather(out){
    const last = n => out[out.length - n], join2 = n => { const L = out.splice(out.length - n); out.push({k: 'atom', h: L.map(x => x.h).join(''), t: L.map(x => x.t).join(''), n: 1}); };
    let j = i + 1; const wide = s[i - 1] === ' ' || s[i] === '÷'; while (s[j] === ' ') j++; const deep = wide || s[j] === '(';
    for (let g = 0; g < 12; g++){ const a = last(1), b = last(2), c = last(3); if (!a || !b) return; const sp = /^[ \u00a0\u2009\u202f]$/.test(b.t);
      if (sp && c && c.k === 'atom' && a.k === 'atom' && TRIG.test(exp(c.t))){ join2(3); continue; }
      const val = c && c.k === 'atom' && NUMLIKE.test(exp(c.t));
      if (sp && val && a.k === 'atom' && (UNIT.test(exp(a.t)) && !a.n || /^\d{3}(?:\.\d+)?$/.test(a.t) && /(?:^|\D)\d{1,3}$/.test(c.t))) { const un = UNIT.test(exp(a.t)); join2(3); last(1).n = 0; if (un) last(1).v = 1; continue; }
      if ((b.t === '·' || b.t === '×') && c && (c.k === 'atom' || c.k === 'grp')){ join2(3); continue; }
      if (wide && b.t === ' ' && c && c.k === 'atom' && (a.k === 'atom' || a.k === 'grp') && !word(exp(c.t)) && !/^(?:as|is|at|so|if|of|to|by|in|on|or|an|be|it|no|than|with|a)$/i.test(exp(c.t))){ join2(3); continue; }
      const d = last(4), e = last(5); if (deep && b.t === ' ' && c && /^[×·]$/.test(c.t) && d && d.t === ' ' && e && (e.k === 'atom' && !word(exp(e.t)) || e.k === 'grp')){ join2(5); continue; }
      return; } }
  // the plain text of what stands under the line, up to its end
  function ahead(){ let j = i + 1; while (s[j] === ' ') j++; let k = j; while (k < s.length && OP.test(s[k])) k++; return exp(s.slice(j, k)); }
  function operandAhead(){ let j = i + 1; while (s[j] === ' ') j++; return j < s.length && (s[j] === '(' || s[j] === '[' || OP.test(s[j]) || (/[−-]/.test(s[j]) && j + 1 < s.length && (OP.test(s[j + 1]) || s[j + 1] === '('))); }
  function operand(wide){
    let sign = '';
    if (/[−-]/.test(s[i])){ sign = s[i]; i++; }
    let x;
    if (s[i] === '(' || s[i] === '['){ const c = s[i], close = c === '(' ? ')' : ']'; i++; const inner = seq(close); const closed = s[i] === close; if (closed) i++; x = {k: 'grp', h: esc(c) + join(inner) + (closed ? esc(close) : ''), inner: join(inner), br: c, t: c + text(inner) + (closed ? close : '')}; }
    else { let j = i; while (j < s.length && OP.test(s[j])) j++; if (j > i + 1 && s[j - 1] === '.' && s[j - 2] !== '.' && !/[A-Za-z]\.[A-Za-z]/.test(s.slice(i, j)) && (j === s.length || /\s/.test(s[j]))) j--; /* the full stop of the sentence */ const t = s.slice(i, j); i = j; x = {k: 'atom', h: esc(t), t};
      // μ/cos β: the angle belongs to the function
      if (TRIG.test(exp(t)) && /^[ \u00a0]+[0-9A-Za-zͰ-Ͽ\uE000-\uF8FF]/.test(s.slice(i))){ let q = i; while (/[ \u00a0]/.test(s[q])) q++; i = q; while (q < s.length && OP.test(s[q])) q++; const u = s.slice(i, q); i = q; x = {k: 'atom', h: x.h + ' ' + esc(u), t: t + ' ' + u}; }
      // a function under the line keeps its brackets: 1/ln(10), 1/log10(x), 1/f(x)
      if (s[i] === '(' && (/^(?:[A-Za-z]{2,}\d*|[fgh])$/.test(exp(t)) || /[√∛^]$/.test(t))){ i++; const inner = seq(')'), closed = s[i] === ')'; if (closed) i++; x = {k: 'atom', h: x.h + '(' + join(inner) + (closed ? ')' : ''), t: t + '(' + text(inner) + (closed ? ')' : '')}; } }
    // the power of a bracket stays with the bracket: 1/(x − 1)² is 1 over (x − 1)², not (1 over x − 1)²
    while (i < s.length && (/[²³⁴⁵⁶⁷⁸⁹⁰¹⁻ⁿ]/.test(s[i]) || map && s[i] >= '\uE000' && s[i] <= '\uF8FF' && /^<sup/.test(map[s.charCodeAt(i) - 0xE000].h))){ x = {k: 'atom', h: x.h + s[i], t: x.t + s[i]}; i++; }
    // a power written after it belongs to it: 1/x^2 is 1 over x², not (1/x)²
    for (;;){ let j = i; while (s[j] === ' ') j++;
      if (s[j] !== '^') break;
      i = j + 1; while (s[i] === ' ') i++;
      const p = operand();
      x = {k: 'atom', h: x.h + '^' + p.h, t: x.t + '^' + p.t};
    }
    // "E / 2(1 + ν)", written with spaces: all of 2(1 + ν) is under the line. "Q/R(1/T)" is Q over R, times the bracket
    while (wide && x.k !== 'grp' && (s[i] === '(' || s[i] === '[')){ const y = operand(); x = {k: 'atom', h: x.h + y.h, t: x.t + y.t}; if (OP.test(s[i] || ' ')){ const z = operand(); x = {k: 'atom', h: x.h + z.h, t: x.t + z.t}; } }
    if (sign) x = {k: 'atom', h: esc(sign) + inside(x), t: sign + x.t};
    return x;
  }
  return join(seq(null));
}

// ---------- a line of working (HTML in, HTML out) ----------
const dec = t => t.replace(/&(amp|lt|gt|quot|nbsp|emsp|ensp|thinsp|minus|times|middot|#39|#\d+);/g, (m, k) => ({amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0', emsp: '\u2003', ensp: '\u2003', thinsp: '\u2009', minus: '−', times: '×', middot: '·', '#39': "'"}[k] || (k[0] === '#' ? String.fromCodePoint(+k.slice(1)) : m)));
const VOID = /^(?:br|hr|img|input|col|wbr)$/, KEEP = /^(?:code|pre|textarea|select|button|svg|script|style|canvas|video|a)$/, BLOCK = /^(?:div|p|table|ul|ol|details|h[1-6]|section|hr|pre|svg)$/, INL = /^(?:b|i|em|strong|u|s|small|mark|abbr|sup|sub)$/;
function parse(html){
  const root = {kids: []}, st = [root], re = /<!--[\s\S]*?-->|<(\/?)([A-Za-z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|[^<]+|</g; let m;
  while ((m = re.exec(html))){ const top = st[st.length - 1];
    if (!m[2]){ if (!m[0].startsWith('<!--')) top.kids.push({x: dec(m[0])}); continue; }
    const tag = m[2].toLowerCase(); if (m[1]){ for (let k = st.length - 1; k > 0; k--) if (st[k].tag === tag){ st[k].end = `</${m[2]}>`; st.length = k; break; } continue; }
    const n = {tag, open: m[0], at: m[3], kids: [], end: ''}; top.kids.push(n); if (!VOID.test(tag) && !/\/$/.test(m[3])){ n.end = `</${m[2]}>`; st.push(n); } }
  // <b>a = b</b> → <b>a</b> = <b>b</b>, so that the line can break at the sign
  const cut = L => L.flatMap(n => { if (n.x != null) return [n]; n.kids = cut(n.kids); if (n.tag !== 'b' || !n.kids.some(k => k.x != null && /\s[=≈]\s/.test(k.x)) || n.kids.some(k => k.x == null && !/^su[bp]$/.test(k.tag))) return [n]; const out = []; let run = []; const go = () => { if (run.length && (txt(run).trim())) out.push({...n, kids: run}); run = []; }; n.kids.forEach(k => { if (k.x == null){ run.push(k); return; } k.x.split(/(\s[=≈]\s)/).forEach((q, i) => { if (i % 2){ go(); out.push({x: q}); } else if (q) run.push({x: q}); }); }); go(); return out; });
  return cut(root.kids); }
const raw = L => L.map(n => n.x != null ? esc(n.x).replace(/\u00a0/g, '&nbsp;') : n.open + raw(n.kids) + n.end).join(''), txt = L => L.map(n => n.x != null ? n.x : txt(n.kids)).join('');
const isKept = n => KEEP.test(n.tag) || /class="[^"]*\b(?:frc|chn|mono|noway)\b|data-nofrac/.test(n.at);
// inline nodes → a string in which every element is one private character
function flat(L, map){ return L.map(n => { if (n.x != null) return n.x.replace(/[\uE000-\uF8FF]/g, '').replace(/\s+/g, c => /[\u00a0\u2003]/.test(c) ? c : ' '); if (n.tag === 'br') return '\n'; map.push({h: isKept(n) ? raw([n]) : n.open + (/class="fr"/.test(n.at) ? n.kids.map(k => k.x != null ? esc(k.x) : k.open + inner(k.kids) + k.end).join('') : inner(n.kids, n.tag === 'i')) + n.end, t: /^su[bp]$/.test(n.tag) && !/^[−-]?\d+$/.test(txt(n.kids)) ? '' : txt(n.kids), el: n}); return String.fromCharCode(0xE000 + map.length - 1); }).join(''); }
const fill = (h, map) => h.replace(/aria-label="[^"]*"/g, a => a.replace(/[\uE000-\uF8FF]/g, c => esc(map[c.charCodeAt(0) - 0xE000].t))).replace(/[\uE000-\uF8FF]/g, c => map[c.charCodeAt(0) - 0xE000].h);
const math1 = (s, map, u) => fill(fracHTML(protect(s.replace(/(^|[\s(\[=|·,])-(?=[\d(√.\uE000-\uF8FF]|[A-Za-z](?![A-Za-z]))/g, '$1−').replace(/([\dA-Za-z)\uE000-\uF8FF]) - (?=[\dA-Za-z(√\uE000-\uF8FF])/g, (m, a, k, t) => /[A-Za-z]{3,}$/.test(t.slice(0, k + 1)) && !/^ - [\d(√]/.test(t.slice(k + 1)) ? m : a + ' − '), map), map, u), map).replace(/\u00a0/g, '&nbsp;');
// |x| and ‖u‖ are one piece each
// 10^-6, e^(−t/τ): the power is written as one
const power = (s, map) => s.replace(/\^(?:\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)|([−-]?(?:\d+(?:\.\d+)?|[A-Za-zα-ω](?![A-Za-z(]))))/g, (m, a, b) => { const q = a ?? b; map.push({h: `<sup>${math1(q, map)}</sup>`, t: m.replace(/[\uE000-\uF8FF]/g, c => map[c.charCodeAt(0) - 0xE000].t)}); return String.fromCharCode(0xE000 + map.length - 1); });
const protect = (s0, map) => (s0.includes('^') ? power(s0, map) : s0).replace(/‖([^‖\n]{1,60})‖|\|(\S[^|\n]{0,40}?)\|(?!\S*\|)/g, (m, a, b) => { if (b && (/\s$/.test(b) || !/[\/÷]/.test(s0))) return m; const q = a || b; map.push({h: m[0] + math1(q, map) + m[0], t: m.replace(/[\uE000-\uF8FF]/g, c => map[c.charCodeAt(0) - 0xE000].t)}); return String.fromCharCode(0xE000 + map.length - 1); });
// fractions only, in inline content; blocks inside are handled one by one
function inner(L, u){
  let out = '', run = []; const go = () => { if (run.length){ const map = []; const s = flat(run, map); out += s.split('\n').map(q => math1(q, map, u)).join('<br>'); run = []; } };
  for (const n of L){ if (n.x == null && (BLOCK.test(n.tag) || /^(?:tr|td|th|thead|tbody|tfoot|li|summary|caption|colgroup)$/.test(n.tag))){ go(); out += isKept(n) ? raw([n]) : n.open + inner(n.kids) + n.end; } else run.push(n); }
  go(); return out; }
const WORD = /(?:^|[\s(“])(?!(?:sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|asin|acos|atan|log|exp|det|adj|max|min|mod|rank|dim|proj|lim|mol|rad|rev|rpm|MPa|GPa|kPa|bar|deg|and|per|cycles|for|turns|teeth)\b)(?![A-Z]+\b)[A-Za-zé]{3,}(?=[\s,.:;)”]|$)/;
function scan(s){ // positions at bracket depth 0
  const d = []; let k = 0, bad = false; for (const c of s){ if (c === '(' || c === '[' || c === '{') k++; d.push(k); if (c === ')' || c === ']' || c === '}'){ k--; if (k < 0){ bad = true; k = 0; } } } return {d, bad: bad || k > 0}; }
const REL = /\s([=≈])\s/g;
function stepLine(s0, map){ // one line → [{l: left side, r: [right sides]} | {p: text}]
  const s = s0.trim(), plain = q => q.replace(/[\uE000-\uF8FF]/g, c => map[c.charCodeAt(0) - 0xE000].t), {d, bad} = scan(s), cuts = []; if (!s) return [];
  const starts = q => { const t = plain(q).trim(), m = /^(?:so |and |with |then |thus )?((?:[^\s=≈,;:]|(?:\s[−+·×]\s)|\([^)]*\)){1,26}(?:\([^)]*\))?)\s?[=≈]\s/.exec(t); return !!m && !WORD.test(' ' + m[1] + ' '); };
  if (!bad){ const re = /[,;]?[\s\u00a0]+(?:⇒|⟹|⟶|→|⟺)[\s\u00a0]+|\s*[\u2003]+\s*|(?:,|;)?(?: *\u00a0 *){2,}|(?:,|;)?(?: \u00a0|\u00a0 )\s*|[,;] (?:and |so |thus |then )?|:\s|\s(?:⇒|⟹|⟶|→|⟺)\s|\. (?=\S)/g; let m;
    while ((m = re.exec(s))){ if (d[m.index]) continue; const rest = s.slice(m.index + m[0].length), before = s.slice(cuts.length ? cuts[cuts.length - 1].b : 0, m.index), sp = /[\u2003]|\u00a0/.test(m[0]) && !/[⇒⟹⟶→⟺]/.test(m[0]), arrow = /[⇒⟹⟶→⟺]/.test(m[0]); if (!rest.trim() || !before.trim()) continue;
      if (m[0][0] === ':' && before.length > 90) continue; if (sp && !arrow ? true : arrow ? starts(rest) && /[=≈]/.test(plain(before)) : m[0].startsWith('.') ? /[=≈]/.test(plain(before)) && (starts(rest) || /^[A-Z‘“]/.test(plain(rest))) : starts(rest) || m[0][0] !== ':' && /[=≈]/.test(plain(before)) && /^[^=≈,;:]{1,45}\s[=≈]\s/.test(plain(rest))) cuts.push({a: m.index, b: m.index + m[0].length, sep: m[0], arrow: arrow ? m[0].trim() : '', soft: /^[,;]/.test(m[0].trim()) || sp}); } }
  const P = []; let at = 0; cuts.forEach(c => { P.push({s: s.slice(at, c.a) + (/^[:.]/.test(c.sep.trim()) ? c.sep.trim()[0] : ''), soft: c.soft || c.sep.trim() === ':', col: c.sep.trim() === ':'}, {mark: c.arrow}); at = c.b; }); P.push({s: s.slice(at)});
  // the arrow belongs to the line it leads to
  const Q = []; let pre = '', soft = false, col = false; P.forEach(q => { if (q.mark != null){ pre = q.mark; return; } Q.push({s: (pre ? pre + ' ' : '') + q.s.trim(), join: soft, col}); pre = ''; soft = q.soft; col = q.col; });
  // short givens (a = 3, b = 5 mm) keep one line together
  const simple = q => { const t = plain(q); return (t.match(/[=≈]/g) || []).length < 2 && !/[\/÷×√∫]|\s[+−·]\s/.test(t) && t.length < 26; }, R = []; Q.forEach(q => { const p = R[R.length - 1]; if (p && q.join && simple(q.s) && !(/[=≈]/.test(plain(p.s)) && /[=≈]/.test(plain(q.s))) && (p.simple || q.col || WORD.test(plain(p.s)) && (plain(p.s).match(/[=≈]/g) || []).length < 2 && !/[\/÷]/.test(plain(p.s))) && p.len + plain(q.s).length < 64){ p.s += (q.col ? ' ' : ', ') + q.s; p.many = 1; p.len += plain(q.s).length + 2; } else R.push({s: q.s, simple: simple(q.s), len: plain(q.s).length}); });
  return R.map(q => q.many ? {p: q.s} : chain(q.s, plain)); }
function chain(s, plain){
  const {d, bad} = scan(s), at = []; if (bad) return {p: s}; let m; REL.lastIndex = 0; if (/^[=≈]\s/.test(s)) at.push(0); while ((m = REL.exec(s))){ if (!d[m.index]) at.push(m.index + 1); REL.lastIndex = m.index + 2; }
  if (at.length < 2) return {p: s};
  const seg = at.map((a, k) => s.slice(a, at[k + 1] ?? s.length).trim()); for (let k = 0; k < seg.length - 1; k++) if (/[,;]\s|[⇒⟹⟶→⟺⟷]|\s(?:to|in|of|at|is|by|on|if|or|so|as|we|it|where|when|with|for|and|then|from|meets|gives|reaches|starts|has|are|the)\s/.test(plain(seg[k]).replace(/\([^()]*\)|under the|over the|of all|times the/g, ''))) return {p: s};
  return {l: s.slice(0, at[0]).trim(), r: seg}; }
function stepHTML(html){
  let out = '', run = []; const kids = parse(html);
  const go = () => { if (!run.length) return; const map = [], s = flat(run, map); run = []; if (!s.trim()) return; const L = s.split('\n').flatMap(q => stepLine(unwrap(q, map), map)), pl = t => t.replace(/[\uE000-\uF8FF]/g, c => map[c.charCodeAt(0) - 0xE000].t);
    const H = L.map(q => q.p != null ? [math1(q.p, map)] : [q]); const one = H.length === 1 && L[0].p != null;
    out += H.map(([q]) => typeof q === 'string' ? (one ? q : `<span class="ln">${q}</span>\n`) : (wide => `<span class="chn">${q.l ? `<span class="cl${wide ? ' w' : ''}">${math1(q.l, map)} </span>` : ''}${q.r.map((x, k) => `<span class="cr"${q.l && (k || wide) || !q.l ? ' data-c' : ''}>${math1(x, map)}</span>`).join('\n')}</span>\n`)(pl(q.l).length > 22)).join(''); };
  for (const n of kids){ if (n.x == null && BLOCK.test(n.tag)){ go(); out += isKept(n) ? raw([n]) : n.open + inner(n.kids) + n.end; } else run.push(n); }
  go(); return out; }
// <b>a = b = c</b> or a span around the whole working: look inside
function unwrap(q, map){ return q.replace(/[\uE000-\uF8FF]/g, c => { const e = map[c.charCodeAt(0) - 0xE000]; if (!e.el || !/^(?:b|span)$/.test(e.el.tag) || isKept(e.el) || /class="(?:fr|mx|mut|frw|nc)\b/.test(e.el.at) || (txt([e.el]).match(/\s[=≈]\s/g) || []).length < 2) return c; const f = flat(e.el.kids, map); return f.includes('\n') ? c : e.el.tag === 'b' ? c : f; }); }

// ---------- on the page ----------
const INLINE = 'B,I,EM,STRONG,U,S,SMALL,MARK,ABBR,SUP,SUB,SPAN,BR,LABEL'.split(','), busy = 'input,select,textarea,button,svg,canvas,details,a,[data-act]';
// one line of working: laid out by stepHTML
function lines(el){ if (el.querySelector('.chn,.frc,.ln')) return false; const h = el.innerHTML; if (el.querySelector(busy)) return fracify(el); if (!/[\/÷=≈⇒\u2003]|&[en]?[mn]?b?sp;/.test(h)) return false; const n = stepHTML(h); if (n === h) return false; const plainBefore = el.textContent; el.innerHTML = n; if (!el.textContent.trim() && plainBefore.trim()) el.innerHTML = h; return true; }
// fractions anywhere inside el, without touching buttons, inputs or drawings
function fracify(el){
  if (!el || typeof document === 'undefined' || !/[\/÷]/.test(el.textContent)) return false; let done = false;
  const walk = e => { if (e.nodeType !== 1 || !/[\/÷]/.test(e.textContent) || e.matches('code,pre,textarea,input,select,button,svg,script,style,.frc,.mono,[data-nofrac]')) return; const K = [...e.children];
    if (K.every(k => INLINE.includes(k.tagName)) && !e.querySelector(busy + ',.frc,table,div,p')){ const h = e.innerHTML, n = inner(parse(h)); if (n.includes('class="frc"') && n !== h){ e.innerHTML = n; done = true; } return; }
    [...e.childNodes].forEach(n => { if (n.nodeType === 3 && /[\/÷]/.test(n.nodeValue)){ const h = fracHTML(n.nodeValue); if (h.includes('class="frc"')){ const sp = document.createElement('span'); sp.className = 'frw'; sp.innerHTML = h; n.replaceWith(sp); done = true; } } else walk(n); }); };
  walk(el); return done; }
// 1200000 is read as 1 200 000: small gaps by style only, so the text itself (copying, searching) stays the same
const BIG = '#v-mech .msum, #v-materials .msum, #v-mecha .msum, #v-electrical .msum, #v-mech .eout, #v-materials .eout, #v-mecha .eout, #v-electrical .eout, #v-elec .eout, #v-practice .prq, #v-practice .prans, #v-mech .mwork';
function group(el){
  const W = document.createTreeWalker(el, 4, {acceptNode: n => /\d{5}/.test(n.nodeValue) && !n.parentElement.closest('svg,code,pre,textarea,input,.mono,.dgr') ? 1 : 2}), L = []; while (W.nextNode()) L.push(W.currentNode);
  L.forEach(n => { const h = groupText(n.nodeValue); if (h){ const s = document.createElement('span'); s.className = 'dgr'; s.innerHTML = h; n.replaceWith(s); } });
}
const groupText = t => { let hit = false; const h = esc(t).replace(/(^|[^\d.\w])(\d{5,})(?![\d\w])/g, (m, a, d) => { hit = true; return a + d.replace(/\B(?=(\d{3})+$)/g, '\u0000').split('\u0000').map((x, i) => i ? `<span class="dg3">${x}</span>` : x).join(''); }); return hit ? h : ''; };
// every solution on the site: watched, so new answers get the same layout. ROWS are lines of working, WATCH everything else that shows results
const ROWS = '.eq, .mgl dd, .mgt, ol.stl > li, #nsug ol > li, #hist .x', WATCH = '#hist .a, #cprev, .res, .eout, .eans, .msum, .nsh, .nsr, #nsug ol, .prq, .prans, #clout, .clcalc';
function watch(){
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  let pend = false, seen = new WeakMap(); const fresh = el => { const k = seen.get(el); return !k || k[0] !== el.firstChild || k[1] !== el.lastChild || k[2] !== el.childNodes.length || k[3] !== el.textContent.length; }, mark = el => seen.set(el, [el.firstChild, el.lastChild, el.childNodes.length, el.textContent.length]);
  const run = () => {
    pend = false; let hist = false; const skip = el => el.closest('#v-db,#v-lab,#v-dev,[data-nofrac]');
    document.querySelectorAll(ROWS).forEach(el => { if (fresh(el) && !skip(el)){ if (lines(el) && el.closest('#hist')) hist = true; mark(el); } });
    document.querySelectorAll(WATCH).forEach(el => { if (fresh(el) && !skip(el)){ if (fracify(el) && el.closest('#hist')) hist = true; mark(el); } });
    document.querySelectorAll(BIG).forEach(group);
    // the answers got taller: keep the newest one in view
    if (hist){ const h = document.getElementById('hist'); if (h) h.scrollTop = h.scrollHeight; }
  };
  new MutationObserver(ms => { if (!pend && ms.some(m => !(m.target.nodeType === 1 && m.target.closest('svg')))){ pend = true; requestAnimationFrame(run); } }).observe(document.body, {childList: true, subtree: true, characterData: true});
  run();
}
if (typeof document !== 'undefined'){ if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch(); }
return {fracHTML, fracify, stepHTML, lines, WATCH, ROWS};
});
