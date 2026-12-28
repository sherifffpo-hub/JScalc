/* On-screen math keyboard: docked in Calc, slides up for any [data-mk] input elsewhere. */
(function(){
'use strict';
const K = (l, t = l, b = 0, c = '') => ({l, t, b, c});
const A = (l, a, c = 'op') => ({l, a, c});
const PAGES = {
  '123': {cols: 6, keys: [
    K('x','x',0,'f'), K('(','('), K(')',')'), K('^','^',0,'op'), K('÷','/',0,'op'), A('⌫','bs'),
    K('7'), K('8'), K('9'), K('×','*',0,'op'), K('√','sqrt()',1,'f'), A('AC','clear'),
    K('4'), K('5'), K('6'), K('−','-',0,'op'), K('π','pi',0,'f'), A('←','left'),
    K('1'), K('2'), K('3'), K('+','+',0,'op'), K(',',', ',0,'f'), A('→','right'),
    K('0'), K('.'), K('EXP','e',0,'f'), K('=','=',0,'op'), K('ans','ans',0,'f'), A('↵','enter','eq')]},
  'f(x)': {cols: 6, keys: [
    K('sin','sin()',1,'f'), K('cos','cos()',1,'f'), K('tan','tan()',1,'f'), K('ln','ln()',1,'f'), K('log','log()',1,'f'), A('⌫','bs'),
    K('sin⁻¹','asin()',1,'f'), K('cos⁻¹','acos()',1,'f'), K('tan⁻¹','atan()',1,'f'), K('eˣ','exp()',1,'f'), K('10ˣ','10^',0,'f'), A('AC','clear'),
    K('x²','^2',0,'f'), K('x⁻¹','^-1',0,'f'), K('|x|','abs()',1,'f'), K('n!','!',0,'f'), K('mod',' mod ',0,'f'), A('←','left'),
    K('i','i',0,'f'), K('y','y',0,'f'), K('d/dx','deriv(, x)',4,'f'), K('∫','integ(, x, 0, 1)',11,'f'), K('solve','solve(, x)',4,'f'), A('→','right'),
    K('lim','lim(, x, 0)',7,'f'), K('[',' ['), K(';','; '), K(']',']'), K('=','=',0,'op'), A('↵','enter','eq')]},
  'ENG': {cols: 6, keys: [
    K('Ω',' ohm',0,'f'), K('kΩ',' kohm',0,'f'), K('V',' V',0,'f'), K('mA',' mA',0,'f'), K('A',' A',0,'f'), A('⌫','bs'),
    K('µF',' uF',0,'f'), K('nF',' nF',0,'f'), K('mH',' mH',0,'f'), K('Hz',' Hz',0,'f'), K('W',' W',0,'f'), A('AC','clear'),
    K('to',' to ',0,'f'), K('R∥R','par(, )',3,'f'), K('dB','db()',1,'f'), K('deg',' deg',0,'f'), K('rad',' rad',0,'f'), A('←','left'),
    K('det','det()',1,'f'), K('inv','inv()',1,'f'), K('eigs','eigs()',1,'f'), K('Aᵀ','transpose()',1,'f'), K('[ ]','[]',1,'f'), A('→','right'),
    K('a','a',0,'f'), K('b','b',0,'f'), K('f(x)=','f(x) = ',0,'f'), K('∠','abs()',1,'f'), K('arg','arg()',1,'f'), A('↵','enter','eq')]},
  'abc': {cols: 10, keys: [
    ...'qwertyuiop'.split('').map(c => K(c)),
    ...'asdfghjkl'.split('').map(c => K(c)), A('⌫','bs'),
    ...'zxcvbnm'.split('').map(c => K(c)), K('_'), K('␣',' '), A('↵','enter','eq')]}
};

const SAY = {bs: 'Backspace', clear: 'Clear all', left: 'Cursor left', right: 'Cursor right', enter: 'Enter', '÷': 'Divide', '×': 'Multiply', '−': 'Minus', '+': 'Plus', '^': 'Power', '√': 'Square root', 'π': 'Pi', '(': 'Open bracket', ')': 'Close bracket', ',': 'Comma', '.': 'Decimal point', '=': 'Equals', '∫': 'Integral', '∠': 'Magnitude', '␣': 'Space', '[': 'Open square bracket', ']': 'Close square bracket', ';': 'Semicolon', 'x²': 'Square', 'x⁻¹': 'Reciprocal', '|x|': 'Absolute value', 'R∥R': 'Parallel resistance', 'Aᵀ': 'Transpose'};
const kb = EC.kb = {target: null};
function act(t, k){
  if (!t) return;
  const v = t.value, s = t.selectionStart ?? v.length, e = t.selectionEnd ?? v.length;
  const set = (val, pos) => { t.value = val; try{ t.setSelectionRange(pos, pos); }catch(x){} t.dispatchEvent(new Event('input', {bubbles: true})); };
  if (k.a === 'bs'){ if (s !== e) set(v.slice(0, s) + v.slice(e), s); else if (s > 0) set(v.slice(0, s - 1) + v.slice(s), s - 1); }
  else if (k.a === 'clear') set('', 0);
  else if (k.a === 'left') try{ t.setSelectionRange(Math.max(0, s - 1), Math.max(0, s - 1)); }catch(x){}
  else if (k.a === 'right') try{ t.setSelectionRange(Math.min(v.length, e + 1), Math.min(v.length, e + 1)); }catch(x){}
  else if (k.a === 'enter') t.dispatchEvent(new CustomEvent('kbenter', {bubbles: true}));
  else { const ins = k.t; set(v.slice(0, s) + ins + v.slice(e), s + ins.length - k.b); }
}
kb.build = (el, opt = {}) => {
  let page = '123';
  const draw = () => {
    const P = PAGES[page];
    el.innerHTML = `<div class="pages">${Object.keys(PAGES).map(p => `<button data-p="${p}" aria-selected="${p === page}">${p}</button>`).join('')}${opt.sheet ? '<button data-p="__sys" title="System keyboard">⌨</button><button data-p="__hide">✕</button>' : ''}</div>
    <div class="grid" style="grid-template-columns:repeat(${P.cols},minmax(0,1fr))">${P.keys.map((k, i) => `<button class="k ${k.c || ''}" data-i="${i}"${SAY[k.a || k.l] ? ` aria-label="${SAY[k.a || k.l]}"` : ''}>${EC.esc(k.l)}</button>`).join('')}</div>`;
  };
  el.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.p === '__hide'){ kb.hide(); return; }
    if (b.dataset.p === '__sys'){ const t = kb.target; kb.hide(); if (t){ t.setAttribute('inputmode', 'text'); t.dataset.sys = '1'; t.blur(); setTimeout(() => t.focus(), 30); } return; }
    if (b.dataset.p){ page = b.dataset.p; draw(); return; }
    const k = PAGES[page].keys[+b.dataset.i];
    const t = opt.target ? opt.target() : kb.target;
    act(t, k);
    if (t && k.a !== 'enter') t.focus({preventScroll: true});
  });
  draw();
};
// sheet keyboard for inputs outside Calc
const sheet = () => document.getElementById('kbsheet');
// the keys take the bottom of the page: main gives up that height, so Compute can always be scrolled into view
const room = (on, quiet) => { const m = document.querySelector('main'); if (!m || !on && !m.classList.contains('kbup')) return; m.classList.toggle('kbup', on); if (on) m.style.setProperty('--kbh', sheet().offsetHeight + 'px'); else m.style.removeProperty('--kbh'); if (!quiet) window.dispatchEvent(new Event('resize')); };
kb.show = t => { kb.target = t; const s = sheet(); s.classList.add('show'); s.setAttribute('aria-hidden', 'false'); room(true); setTimeout(() => { if (kb.target === t && s.classList.contains('show')) try { t.scrollIntoView({block: 'center'}); } catch (e){} }, 0); };
kb.hide = () => { const s = sheet(); s.classList.remove('show'); s.setAttribute('aria-hidden', 'true'); room(false); };
window.addEventListener('resize', e => { if (e.isTrusted && sheet() && sheet().classList.contains('show')) room(true, true); });
document.addEventListener('keydown', e => { const s = sheet(), l = document.getElementById('clib'); if (e.key === 'Escape' && s && s.classList.contains('show') && !(l && !l.hidden) && !document.querySelector('dialog[open]')) kb.hide(); });
document.addEventListener('focusin', e => {
  const t = e.target;
  if (t.matches && t.matches('[data-mk]') && !t.dataset.sys){ t.setAttribute('inputmode', 'none'); kb.show(t); }
});
document.addEventListener('pointerdown', e => {
  const s = sheet(); if (!s || !s.classList.contains('show')) return;
  if (s.contains(e.target) || (e.target.matches && e.target.matches('[data-mk]'))) return;
  kb.hide();
});
document.addEventListener('kbenter', e => { if (e.target.matches('[data-mk]') && !e.target.closest('#v-calc')){ e.target.dispatchEvent(new Event('change', {bubbles: true})); kb.hide(); e.target.blur(); } });
document.addEventListener('DOMContentLoaded', () => kb.build(sheet(), {sheet: true}));
})();
