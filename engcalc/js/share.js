/* Copy a worked solution as plain text, or print it / save it as PDF. One bar for every calculator:
   EC.share.bar(host, () => [elements], 'Title')  → adds the two buttons once.                        */
(function(){
'use strict';
const SUP = {'0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '−': '⁻', '+': '⁺', n: 'ⁿ', T: 'ᵀ'};
function text(node){
  if (node.nodeType === 3) return node.nodeValue.replace(/\s+/g, ' ');
  if (node.nodeType !== 1 || node.hidden || node.matches('button,script,style,textarea,input,select,.nocopy,.shbar')) return '';
  const kids = () => [...node.childNodes].map(text).join(''), t = node.tagName, wrap = s => /[+−\-·×\s]/.test(s.trim()) ? `(${s.trim()})` : s.trim();
  if (t === 'svg' || t === 'SVG') return '';
  if ((node.classList.contains('fr') || node.classList.contains('frc')) && node.children.length === 2) return wrap(text(node.children[0])) + '/' + wrap(text(node.children[1]));
  if (t === 'SUB'){ const s = kids().trim(); return s ? (/^\w+$/.test(s) ? '_' + s : `_(${s})`) : ''; }
  if (t === 'SUP'){ const s = kids().trim(); return [...s].every(c => SUP[c]) ? [...s].map(c => SUP[c]).join('') : `^(${s})`; }
  if (t === 'SPAN' && node.parentNode.classList.contains('ch')) return '\n' + kids();
  if (node.classList.contains('ln')) return kids() + '\n';
  if (node.classList.contains('cr')) return (node.previousElementSibling && node.hasAttribute('data-c') ? '\n   ' : ' ') + kids().trim() + (node.nextElementSibling ? '' : '\n');
  if (t === 'BR') return '\n';
  if (t === 'TD' || t === 'TH') return kids().trim() + (node.nextElementSibling ? '\t' : '');
  if (t === 'LI') return `\n${node.parentNode.tagName === 'OL' ? [...node.parentNode.children].indexOf(node) + 1 + '. ' : '• '}${kids().trim()}`;
  if (/^H\d$/.test(t)) return `\n\n${kids().trim()}\n`;
  if (/^(P|DIV|TR|TABLE|UL|OL|DETAILS|SUMMARY|PRE|SECTION)$/.test(t)) return `\n${kids()}\n`;
  return kids();
}
const plain = els => els.filter(Boolean).map(text).join('\n').replace(/ /g, ' ').replace(/[ ]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
async function copy(s){
  try { await navigator.clipboard.writeText(s); return true; } catch (e){}
  const a = document.createElement('textarea'); a.value = s; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e){} a.remove(); return ok;
}
const CSS = `:root{--ink:#111;--bg:#fff;--mut:#555;--line:#999;--acc:#111;--ans:#000;--g1:#555;--g2:#333;--sel:#111;--panel:#fff;--panel2:#f6f6f6;--hl:#eee;--hi:#111;--lo:#fff;--grid2:#ddd;--err:#a00}
body{font:14px/1.6 "IBM Plex Sans",system-ui,sans-serif;color:#111;margin:18mm 15mm}h1{font-size:20px;margin:0 0 4px}.mut,.hint{color:#555}h3,h4{font-size:14px;margin:14px 0 4px;break-after:avoid}
.eq{background:#f6f6f6;border-radius:6px;padding:6px 10px;margin:4px 0;line-height:2}.fr{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;line-height:1.25;margin:0 2px}.fr>span:first-child{border-bottom:1.2px solid;padding:0 3px}.fr>span:last-child{padding:0 3px}
table{border-collapse:collapse;margin:6px 0;font-size:13px}td,th{border:1px solid #bbb;padding:3px 8px;text-align:left}.eans .ch{display:flex;flex-wrap:wrap;gap:2px 16px}svg{max-width:360px;width:100%;height:auto}svg text{font:11px system-ui;fill:#111}svg path,svg line,svg rect,svg circle{stroke:#333}.st,.eq,tr{break-inside:avoid}.draw svg{max-width:100%;max-height:90mm}button,textarea,input,select,.nocopy,.shbar{display:none!important}.err{color:#a00}pre{white-space:pre-wrap;font:13px/1.6 monospace}
.frc{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;line-height:1.15;margin:0 .14em;font-size:.92em}.frc>.fn{border-bottom:1px solid;padding:0 .2em}.frc>.fd{padding:0 .2em}.ln{display:block}.ln+.ln,.ln+.chn,.chn+.ln,.chn+.chn{margin-top:.35em}.chn{display:grid;grid-template-columns:max-content minmax(0,1fr);column-gap:.45em;row-gap:.6em;align-items:center}.chn>.cl.w{grid-column:1/-1;white-space:normal}.chn>.cr[data-c]{grid-column:2}`;
function print(title, els, draw){
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; f.setAttribute('aria-hidden', 'true'); f.title = 'Print'; document.body.appendChild(f);
  const body = els.filter(Boolean).map(e => { const c = e.cloneNode(true); c.querySelectorAll('details').forEach(d => d.open = true); c.querySelectorAll('[hidden]').forEach(d => d.remove()); return `<div>${c.tagName === 'PRE' ? c.outerHTML : c.innerHTML}</div>`; }).join('');
  const d = f.contentDocument; d.open(); d.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${EC.esc(title)}</title><style>${CSS}</style></head><body><h1>${EC.esc(title)}</h1><p class="mut">JScalc · ${new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'})}</p>${draw ? `<div class="draw">${draw}</div>` : ''}${body}</body></html>`); d.close();
  const bye = () => setTimeout(() => f.remove(), 500); f.contentWindow.addEventListener('afterprint', bye); setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e){ bye(); } }, 60);
  return f;
}
// buttons above the solution
function bar(host, els, title, draw){
  if (host.querySelector(':scope>.shbar')) return;
  const b = document.createElement('div'); b.className = 'shbar'; b.innerHTML = '<button class="btn sm" data-sh="copy">Copy as text</button><button class="btn sm" data-sh="print">Print / PDF</button>';
  b.addEventListener('click', async e => { const k = e.target.closest('[data-sh]'); if (!k) return; const T = typeof title === 'function' ? title() : title, L = els().filter(q => q && !q.hidden && q.textContent.trim());
    if (!L.length){ EC.toast('There is no solution to copy yet.'); return; }
    if (k.dataset.sh === 'copy') EC.toast(await copy(T + '\n\n' + plain(L)) ? 'Solution copied' : 'Copying is blocked by this browser', null, null, 2200); else print(T, L, draw && draw()); });
  host.prepend(b); return b;
}
EC.share = {plain, copy, print, bar};
})();
