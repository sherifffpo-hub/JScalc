/* Answers with a division show it as a real fraction: the top, a line, the bottom (½ written as 1 over 2).
   fracHTML(text) turns "x = (3+√5)/2" into HTML with stacked fractions; fracify(el) does it to the text of an element
   that is already on the page. Units stay on one line ("9.8 m/s^2"). No DOM needed for fracHTML (tested in Node). */
(function(root, factory){
  const F = factory();
  if (typeof module === 'object' && module.exports) module.exports = F;
  else { root.EC = root.EC || {}; root.EC.frac = F; }
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// what can be the top or the bottom of a fraction without brackets: numbers, names, π, √, powers
const OP = /[0-9A-Za-z²³¹µͰ-Ͽ⁰-₟√∞.^_′'!]/;
const ALPHA = /^[A-Za-zµͰ-Ͽ]+$/;
const NUMLIKE = /[0-9)\]]$/;

function fracHTML(src){
  const s = String(src); let i = 0;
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
        if (pv && (pv.k === 'atom' || pv.k === 'grp')) out[out.length - 1] = {k: 'atom', h: pv.h + g.h, t: pv.t + g.t}; else out.push(g);
      } else if (c === '/' && canTop(out) && operandAhead()){
        i++; while (s[i] === ' ') i++;
        const top = out.pop();
        const bot = operand();
        // 3/2i is three halves times i: the i goes after the fraction
        let tail = '';
        if (bot.k === 'atom' && /^[0-9.]+i$/.test(bot.t)){ bot.t = bot.t.slice(0, -1); bot.h = esc(bot.t); tail = 'i'; }
        out.push({k: 'frac', h: `<span class="frc" role="math" aria-label="${esc(top.t)} over ${esc(bot.t)}"><span class="fn">${inside(top)}</span><span class="fd">${inside(bot)}</span></span>${tail}`, t: top.t + '/' + bot.t + tail});
      } else if (OP.test(c)){
        let j = i; while (j < s.length && OP.test(s[j])) j++;
        const t = s.slice(i, j); i = j; const pv = out[out.length - 1];
        if (pv && pv.k === 'grp') out[out.length - 1] = {k: 'atom', h: pv.h + esc(t), t: pv.t + t}; else out.push({k: 'atom', h: esc(t), t});
      } else { out.push({k: 'sep', h: esc(c), t: c}); i++; }
    }
    return out;
  }
  const join = a => a.map(x => x.h).join(''), text = a => a.map(x => x.t).join('');
  // the inside of a fraction part: brackets that only wrap it are not shown
  const inside = x => x.k === 'grp' && x.br === '(' ? x.inner : x.h;
  function canTop(out){
    let k = out.length - 1, sp = false;
    while (k >= 0 && out[k].k === 'sep' && out[k].t === ' '){ k--; sp = true; }
    if (k < 0 || out[k].k === 'sep') return false;
    if (sp){ out.splice(k + 1); }
    const top = out[k];
    // a unit after a number ("9.8 m/s", "5 kΩ/V") stays on one line
    if (top.k === 'atom' && ALPHA.test(top.t)){
      let q = k - 1; while (q >= 0 && out[q].t === ' ') q--;
      if (q < k - 1 && q >= 0 && NUMLIKE.test(out[q].t) && unitAhead()) return false;
    }
    return true;
  }
  function unitAhead(){ let j = i + 1; while (s[j] === ' ') j++; let k = j; while (k < s.length && /[A-Za-zµͰ-Ͽ]/.test(s[k])) k++; return k > j && (k === s.length || !/[0-9(]/.test(s[k])); }
  function operandAhead(){ let j = i + 1; while (s[j] === ' ') j++; return j < s.length && (s[j] === '(' || OP.test(s[j]) || (/[−-]/.test(s[j]) && j + 1 < s.length && (OP.test(s[j + 1]) || s[j + 1] === '('))); }
  function operand(){
    let sign = '';
    if (/[−-]/.test(s[i])){ sign = s[i]; i++; }
    let x;
    if (s[i] === '(' || s[i] === '['){ const c = s[i], close = c === '(' ? ')' : ']'; i++; const inner = seq(close); const closed = s[i] === close; if (closed) i++; x = {k: 'grp', h: esc(c) + join(inner) + (closed ? esc(close) : ''), inner: join(inner), br: c, t: c + text(inner) + (closed ? close : '')}; }
    else { let j = i; while (j < s.length && OP.test(s[j])) j++; const t = s.slice(i, j); i = j; x = {k: 'atom', h: esc(t), t}; }
    if (sign) x = {k: 'atom', h: esc(sign) + inside(x), t: sign + x.t};
    return x;
  }
  return join(seq(null));
}

// the same on the page: every text node of el (not in code or in a fraction already)
function fracify(el){
  if (!el || typeof document === 'undefined') return;
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {acceptNode: n => n.nodeValue.includes('/') && !n.parentNode.closest('code,pre.code,textarea,input,.frc,.fr,script,style,[data-nofrac]') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT});
  const list = []; let done = false; while (tw.nextNode()) list.push(tw.currentNode);
  for (const n of list){
    const h = fracHTML(n.nodeValue); if (!h.includes('class="frc"')) continue;
    const sp = document.createElement('span'); sp.className = 'frw'; sp.innerHTML = h; n.parentNode.replaceChild(sp, n); done = true;
  }
  return done;
}
// answers on these screens are shown with fractions; watched so every new answer gets them
const WATCH = '#v-calc .a, #v-calc .x, #cprev, #v-solve .res, #v-tools .res, #v-elec .res, #v-mech .res, #v-graph .res, #nsug ol, #nsug .nsh, .sv .res';
function watch(){
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  let pend = false;
  const run = () => {
    pend = false; let hist = false;
    document.querySelectorAll(WATCH).forEach(el => { if (fracify(el) && el.closest('#hist')) hist = true; });
    // the answers got taller: keep the newest one in view
    if (hist){ const h = document.getElementById('hist'); if (h) h.scrollTop = h.scrollHeight; }
  };
  new MutationObserver(() => { if (!pend){ pend = true; requestAnimationFrame(run); } }).observe(document.body, {childList: true, subtree: true, characterData: true});
  run();
}
if (typeof document !== 'undefined'){ if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch(); }
return {fracHTML, fracify, WATCH};
});
