/* Characters: every account designs one. EC.avatar.svg(look, {pose}) draws it as SVG.
   Poses: stand, study (typing at a laptop), sleep (laptop closed, head down), walk (carrying the laptop).
   EC.avatar.creator(el, look, onChange) is the character editor used at sign-up and on the profile. */
(function(){
'use strict';
const EC = window.EC = window.EC || {};
const OPTS = {
  gender: [['male', 'Male'], ['female', 'Female'], ['other', 'Other']],
  skin: ['#ffe0c7', '#f9d1b0', '#f1c27d', '#e0ac69', '#c68642', '#a86b3c', '#8d5524', '#6b3e1e', '#4a2b14', '#f5d6c6'],
  hair: ['#111111', '#2b1b12', '#4a2c17', '#6f4626', '#a0612f', '#c9873e', '#e6c27a', '#f1e2b3', '#b9b9b9', '#ffffff', '#b2342c', '#e2557a', '#7b4fd1', '#2f7fd8', '#2aa876'],
  hairStyle: [['short', 'Short'], ['buzz', 'Buzz'], ['spiky', 'Spiky'], ['curly', 'Curly'], ['side', 'Side part'], ['middle', 'Middle part'], ['middlelong', 'Long middle part'], ['long', 'Long'], ['ponytail', 'Ponytail'], ['bun', 'Bun'], ['bob', 'Bob'], ['afro', 'Afro'], ['braids', 'Braids'], ['hijab', 'Hijab'], ['bald', 'Bald']],
  eyes: [['round', 'Round'], ['happy', 'Happy'], ['wide', 'Wide'], ['calm', 'Calm'], ['wink', 'Wink']],
  eyeColor: ['#2b1b12', '#5a3a1a', '#3d6b2e', '#2f6fb0', '#6b6b6b', '#111111'],
  brows: [['soft', 'Soft'], ['thick', 'Thick'], ['raised', 'Raised'], ['none', 'None']],
  mouth: [['smile', 'Smile'], ['grin', 'Grin'], ['neutral', 'Neutral'], ['open', 'Open'], ['smirk', 'Smirk']],
  facial: [['none', 'None'], ['stubble', 'Stubble'], ['mustache', 'Mustache'], ['beard', 'Beard'], ['goatee', 'Goatee']],
  glasses: [['none', 'None'], ['round', 'Round'], ['square', 'Square'], ['sun', 'Sunglasses']],
  top: [['tshirt', 'T-shirt'], ['hoodie', 'Hoodie'], ['shirt', 'Shirt'], ['sweater', 'Sweater'], ['dress', 'Dress']],
  topColor: ['#3d6fd8', '#d84a5b', '#2aa876', '#f2b134', '#7b4fd1', '#222831', '#f4f4f4', '#ff8a3d', '#1fb5c9', '#8b5e3c', '#e97fb2', '#5d6d7e'],
  pants: ['#2c3e66', '#222222', '#6b7a8f', '#8b5e3c', '#3f5f45', '#c8b28a'],
  extra: [['none', 'None'], ['headphones', 'Headphones'], ['cap', 'Cap'], ['earrings', 'Earrings'], ['freckles', 'Freckles']]
};
const DEF = {gender: 'male', skin: OPTS.skin[2], hair: OPTS.hair[1], hairStyle: 'short', eyes: 'round', eyeColor: OPTS.eyeColor[0], brows: 'soft', mouth: 'smile', facial: 'none', glasses: 'none', top: 'hoodie', topColor: OPTS.topColor[0], pants: OPTS.pants[0], extra: 'none'};
// only known option values reach the SVG (looks can come from other users)
const clean = look => { const o = Object.assign({}, DEF); if (look) for (const k of Object.keys(DEF)){ const ok = OPTS[k].map(x => Array.isArray(x) ? x[0] : x); if (ok.includes(look[k])) o[k] = look[k]; } return o; };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = c => Math.max(0, Math.min(255, Math.round(c * k))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join(''); };
const random = () => { const pick = a => a[Math.floor(Math.random() * a.length)]; const v = k => { const p = pick(OPTS[k]); return Array.isArray(p) ? p[0] : p; }; const g = v('gender'); const o = {}; for (const k of Object.keys(DEF)) o[k] = v(k); o.gender = g; if (g === 'female' && o.facial !== 'none') o.facial = 'none'; return o; };

function hairBack(L){
  const c = L.hair, d = shade(c, 0.8);
  switch (L.hairStyle){
    case 'long': case 'middlelong': return `<path d="M33 48 Q30 92 40 104 L80 104 Q90 92 87 48 Z" fill="${d}"/>`;
    case 'middle': return `<path d="M33 46 Q30 72 37 80 L83 80 Q90 72 87 46 Z" fill="${d}"/>`;
    case 'bob': return `<path d="M34 46 Q31 76 40 82 L80 82 Q89 76 86 46 Z" fill="${d}"/>`;
    case 'ponytail': return `<path d="M82 44 Q102 52 96 88 Q92 96 88 86 Q94 62 80 52 Z" fill="${d}"/>`;
    case 'afro': return `<circle cx="60" cy="44" r="36" fill="${c}"/>`;
    case 'braids': return `<path d="M36 50 Q32 84 38 100" stroke="${d}" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="6 3"/><path d="M84 50 Q88 84 82 100" stroke="${d}" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="6 3"/>`;
    case 'hijab': return `<path d="M30 50 Q28 18 60 16 Q92 18 90 50 L94 96 Q60 108 26 96 Z" fill="${c}"/>`;
    case 'bun': return `<circle cx="60" cy="16" r="10" fill="${c}"/>`;
    default: return '';
  }
}
function hairFront(L){
  const c = L.hair;
  switch (L.hairStyle){
    case 'short': return `<path d="M36 46 Q34 22 60 21 Q86 22 84 46 Q80 34 70 32 Q56 36 44 33 Q38 38 36 46 Z" fill="${c}"/>`;
    case 'buzz': return `<path d="M37 42 Q38 24 60 23 Q82 24 83 42 Q72 32 60 32 Q48 32 37 42 Z" fill="${c}" opacity=".85"/>`;
    case 'spiky': return `<path d="M36 46 L34 30 L42 34 L44 18 L52 30 L58 14 L64 29 L72 17 L75 32 L84 27 L84 46 Q74 34 60 34 Q46 34 36 46 Z" fill="${c}"/>`;
    case 'curly': return `<g fill="${c}">${[[38, 38], [44, 28], [53, 23], [63, 22], [73, 26], [81, 34], [84, 44], [36, 46]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8"/>`).join('')}</g>`;
    case 'middle': case 'middlelong': return `<path d="M35 52 Q32 20 60 20 Q88 20 85 52 Q83 36 74 31 Q64 28 60 23 Q56 28 46 31 Q37 36 35 52 Z" fill="${c}"/><path d="M60 23 Q56 34 46 40 Q40 44 37 56" stroke="${shade(c, 0.75)}" stroke-width="1.4" fill="none"/><path d="M60 23 Q64 34 74 40 Q80 44 83 56" stroke="${shade(c, 0.75)}" stroke-width="1.4" fill="none"/>`;
    case 'side': return `<path d="M36 48 Q33 22 60 21 Q87 22 84 44 Q78 30 52 33 Q42 36 36 48 Z" fill="${c}"/><path d="M52 33 Q58 26 70 26" stroke="${shade(c, 0.7)}" stroke-width="1.5" fill="none"/>`;
    case 'long': case 'ponytail': case 'bun': case 'braids': return `<path d="M35 50 Q33 21 60 20 Q87 21 85 50 Q82 34 68 31 Q58 38 40 36 Q36 42 35 50 Z" fill="${c}"/>`;
    case 'bob': return `<path d="M34 54 Q32 20 60 20 Q88 20 86 54 Q84 36 72 32 Q60 36 46 34 Q38 40 34 54 Z" fill="${c}"/>`;
    case 'afro': return `<path d="M34 44 Q38 26 60 26 Q82 26 86 44 Q74 34 60 35 Q46 34 34 44 Z" fill="${c}"/>`;
    case 'hijab': return `<path d="M34 50 Q34 22 60 22 Q86 22 86 50 Q86 32 60 30 Q34 32 34 50 Z" fill="${shade(c, 1.12)}"/>`;
    default: return '';
  }
}
function eyes(L, closed){
  const c = L.eyeColor;
  if (closed) return `<path d="M46 54 Q50 57 54 54 M66 54 Q70 57 74 54" stroke="#3a2a20" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  switch (L.eyes){
    case 'happy': return `<path d="M45 55 Q50 50 55 55 M65 55 Q70 50 75 55" stroke="#3a2a20" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    case 'wide': return `<g><circle cx="50" cy="54" r="5" fill="#fff"/><circle cx="70" cy="54" r="5" fill="#fff"/><circle cx="50" cy="54.5" r="3" fill="${c}"/><circle cx="70" cy="54.5" r="3" fill="${c}"/><circle cx="51" cy="53" r="1" fill="#fff"/><circle cx="71" cy="53" r="1" fill="#fff"/></g>`;
    case 'calm': return `<g><path d="M45 54 Q50 51 55 54" stroke="#3a2a20" stroke-width="1.6" fill="none"/><path d="M65 54 Q70 51 75 54" stroke="#3a2a20" stroke-width="1.6" fill="none"/><circle cx="50" cy="55.5" r="2.4" fill="${c}"/><circle cx="70" cy="55.5" r="2.4" fill="${c}"/></g>`;
    case 'wink': return `<g><circle cx="50" cy="54" r="3.2" fill="${c}"/><circle cx="51" cy="53" r="1" fill="#fff"/><path d="M65 55 Q70 51 75 55" stroke="#3a2a20" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`;
    default: return `<g><circle cx="50" cy="54" r="3.4" fill="${c}"/><circle cx="70" cy="54" r="3.4" fill="${c}"/><circle cx="51.2" cy="52.8" r="1.1" fill="#fff"/><circle cx="71.2" cy="52.8" r="1.1" fill="#fff"/></g>`;
  }
}
function brows(L){
  const c = shade(L.hair === '#ffffff' ? '#8a8a8a' : L.hair, 0.8);
  switch (L.brows){
    case 'thick': return `<path d="M44 46 L56 45 M64 45 L76 46" stroke="${c}" stroke-width="3.2" stroke-linecap="round"/>`;
    case 'raised': return `<path d="M44 45 Q50 41 56 44 M64 44 Q70 41 76 45" stroke="${c}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case 'none': return '';
    default: return `<path d="M45 47 Q50 45 55 46.5 M65 46.5 Q70 45 75 47" stroke="${c}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  }
}
function mouth(L, sleep){
  if (sleep) return `<path d="M56 68 Q60 70 64 68" stroke="#7a3b2e" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  switch (L.mouth){
    case 'grin': return `<path d="M51 65 Q60 75 69 65 Z" fill="#7a2e2e"/><path d="M53 66 L67 66" stroke="#fff" stroke-width="2"/>`;
    case 'neutral': return `<path d="M54 67 L66 67" stroke="#7a3b2e" stroke-width="2" stroke-linecap="round"/>`;
    case 'open': return `<ellipse cx="60" cy="68" rx="4" ry="3.6" fill="#7a2e2e"/>`;
    case 'smirk': return `<path d="M53 67 Q61 69 67 64" stroke="#7a3b2e" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    default: return `<path d="M52 65 Q60 72 68 65" stroke="#7a3b2e" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  }
}
function facial(L){
  const c = shade(L.hair, 0.9);
  switch (L.facial){
    case 'stubble': return `<path d="M42 64 Q60 86 78 64 Q72 78 60 79 Q48 78 42 64 Z" fill="${c}" opacity=".28"/>`;
    case 'mustache': return `<path d="M50 63 Q55 59 60 62 Q65 59 70 63 Q65 65 60 63.5 Q55 65 50 63 Z" fill="${c}"/>`;
    case 'beard': return `<path d="M38 56 Q40 86 60 88 Q80 86 82 56 Q78 70 70 70 Q60 64 50 70 Q42 70 38 56 Z" fill="${c}"/>`;
    case 'goatee': return `<path d="M54 71 Q60 82 66 71 Q60 74 54 71 Z" fill="${c}"/><path d="M51 63 Q60 59 69 63" stroke="${c}" stroke-width="2.4" fill="none"/>`;
    default: return '';
  }
}
function glasses(L){
  switch (L.glasses){
    case 'round': return `<g fill="none" stroke="#222" stroke-width="1.8"><circle cx="50" cy="54" r="7"/><circle cx="70" cy="54" r="7"/><path d="M57 54 L63 54 M43 53 L36 50 M77 53 L84 50"/></g>`;
    case 'square': return `<g fill="none" stroke="#222" stroke-width="1.8"><rect x="42" y="48" width="15" height="11" rx="2"/><rect x="63" y="48" width="15" height="11" rx="2"/><path d="M57 53 L63 53 M42 52 L36 50 M78 52 L84 50"/></g>`;
    case 'sun': return `<g><rect x="42" y="48" width="15" height="10" rx="3" fill="#1b1b1b"/><rect x="63" y="48" width="15" height="10" rx="3" fill="#1b1b1b"/><path d="M57 52 L63 52" stroke="#1b1b1b" stroke-width="2"/></g>`;
    default: return '';
  }
}
function extra(L){
  switch (L.extra){
    case 'headphones': return `<g><path d="M33 52 Q33 16 60 16 Q87 16 87 52" stroke="#2a2a2a" stroke-width="4" fill="none"/><rect x="28" y="46" width="9" height="16" rx="4" fill="#2a2a2a"/><rect x="83" y="46" width="9" height="16" rx="4" fill="#2a2a2a"/></g>`;
    case 'cap': return `<g><path d="M35 42 Q36 18 60 18 Q84 18 85 42 Z" fill="${L.topColor}"/><path d="M58 40 Q80 38 96 44 Q84 46 60 44 Z" fill="${shade(L.topColor, 0.75)}"/></g>`;
    case 'earrings': return `<circle cx="36" cy="64" r="2" fill="#f2c94c"/><circle cx="84" cy="64" r="2" fill="#f2c94c"/>`;
    case 'freckles': return `<g fill="#a0522d" opacity=".45">${[[45, 61], [48, 63], [43, 64], [75, 61], [72, 63], [77, 64]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1"/>`).join('')}</g>`;
    default: return '';
  }
}
function torso(L){
  const c = L.topColor, d = shade(c, 0.78), w = L.gender === 'female' ? 0 : 3;
  let s = '';
  if (L.top === 'dress') s = `<path d="M${40 - w} 88 Q60 82 ${80 + w} 88 L92 150 L28 150 Z" fill="${c}"/>`;
  else s = `<path d="M${36 - w} 92 Q60 82 ${84 + w} 92 L86 140 L34 140 Z" fill="${c}"/>`;
  if (L.top === 'hoodie') s += `<path d="M46 86 Q60 100 74 86" stroke="${d}" stroke-width="5" fill="none"/><path d="M56 98 L56 110 M64 98 L64 110" stroke="${d}" stroke-width="1.5"/><rect x="48" y="118" width="24" height="10" rx="3" fill="${d}"/>`;
  if (L.top === 'shirt') s += `<path d="M52 86 L60 96 L68 86" fill="#fff" stroke="${d}" stroke-width="1"/><path d="M60 96 L60 138" stroke="${d}" stroke-width="1"/>${[104, 114, 124].map(y => `<circle cx="60" cy="${y}" r="1.2" fill="${d}"/>`).join('')}`;
  if (L.top === 'sweater') s += `<path d="M48 87 Q60 94 72 87" stroke="${d}" stroke-width="3" fill="none"/><path d="M36 134 L84 134" stroke="${d}" stroke-width="3"/>`;
  if (L.top === 'tshirt') s += `<path d="M52 86 Q60 92 68 86" stroke="${d}" stroke-width="2" fill="none"/>`;
  return s;
}
const laptopOpen = (x, y) => `<g class="lap"><path d="M${x - 26} ${y} L${x + 26} ${y} L${x + 32} ${y + 6} L${x - 32} ${y + 6} Z" fill="#9aa4b2"/><rect x="${x - 24}" y="${y - 30}" width="48" height="30" rx="2" fill="#c7ced8"/><rect x="${x - 21}" y="${y - 27}" width="42" height="24" rx="1" fill="#2d3e57" class="screen"/><circle cx="${x}" cy="${y - 15}" r="3" fill="#cfd8e3" opacity=".6"/></g>`;
const laptopClosed = (x, y) => `<g class="lap"><rect x="${x - 30}" y="${y}" width="60" height="5" rx="2" fill="#9aa4b2"/><rect x="${x - 28}" y="${y - 2}" width="56" height="3" rx="1" fill="#c7ced8"/></g>`;

// look -> SVG (viewBox 0 0 120 200). pose: stand | study | sleep | walk. withLaptop draws the laptop for study/sleep.
function svg(look, opt = {}){
  const L = clean(look), pose = opt.pose || 'stand', skin = L.skin, sk2 = shade(skin, 0.88);
  const sleep = pose === 'sleep', walk = pose === 'walk', study = pose === 'study';
  const headT = sleep ? 'translate(0 26) rotate(12 60 60)' : study ? 'translate(0 2)' : '';
  let arms;
  if (study) arms = `<path d="M38 98 Q30 130 46 150" stroke="${L.topColor}" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M82 98 Q90 130 74 150" stroke="${L.topColor}" stroke-width="12" fill="none" stroke-linecap="round"/><g class="hands"><circle cx="49" cy="151" r="6" fill="${skin}" class="h1"/><circle cx="71" cy="151" r="6" fill="${skin}" class="h2"/></g>`;
  else if (sleep) arms = `<path d="M36 100 Q30 140 60 146 Q90 140 84 100" stroke="${L.topColor}" stroke-width="13" fill="none" stroke-linecap="round"/>`;
  else if (walk) arms = `<path d="M36 96 Q28 122 40 134" stroke="${L.topColor}" stroke-width="11" fill="none" stroke-linecap="round" class="arm1"/><circle cx="41" cy="136" r="5.5" fill="${skin}"/><path d="M84 96 Q94 112 88 126" stroke="${L.topColor}" stroke-width="11" fill="none" stroke-linecap="round"/><g transform="rotate(-18 88 124)"><rect x="76" y="116" width="34" height="5" rx="2" fill="#9aa4b2"/></g><circle cx="88" cy="127" r="5.5" fill="${skin}"/>`;
  else arms = `<path d="M36 96 Q28 122 32 140" stroke="${L.topColor}" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M84 96 Q92 122 88 140" stroke="${L.topColor}" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="32" cy="143" r="5.5" fill="${skin}"/><circle cx="88" cy="143" r="5.5" fill="${skin}"/>`;
  const legs = L.top === 'dress' ? `<rect x="46" y="150" width="9" height="36" fill="${skin}" class="lg1"/><rect x="65" y="150" width="9" height="36" fill="${skin}" class="lg2"/>`
    : `<rect x="40" y="136" width="19" height="52" rx="5" fill="${L.pants}" class="lg1"/><rect x="61" y="136" width="19" height="52" rx="5" fill="${L.pants}" class="lg2"/>`;
  const shoes = `<g class="shoes"><ellipse cx="49" cy="190" rx="12" ry="5" fill="#2a2a2a" class="lg1"/><ellipse cx="71" cy="190" rx="12" ry="5" fill="#2a2a2a" class="lg2"/></g>`;
  const head = `<g class="head" transform="${headT}">${hairBack(L)}<rect x="53" y="72" width="14" height="14" fill="${sk2}"/><ellipse cx="36" cy="57" rx="4.5" ry="6" fill="${sk2}"/><ellipse cx="84" cy="57" rx="4.5" ry="6" fill="${sk2}"/><ellipse cx="60" cy="54" rx="24" ry="27" fill="${skin}"/>${L.hairStyle === 'hijab' ? '' : ''}${hairFront(L)}${brows(L)}${eyes(L, sleep)}<path d="M59 57 Q57 62 60 63" stroke="${shade(skin, 0.75)}" stroke-width="1.5" fill="none"/>${facial(L)}${mouth(L, sleep)}${sleep ? '' : glasses(L)}${extra(L)}<ellipse cx="45" cy="64" rx="4" ry="2.4" fill="#ff8a8a" opacity=".22"/><ellipse cx="75" cy="64" rx="4" ry="2.4" fill="#ff8a8a" opacity=".22"/></g>`;
  const lap = opt.laptop === false ? '' : study ? laptopOpen(60, 156) : sleep ? laptopClosed(60, 152) : '';
  const zz = sleep ? `<g class="zz" font-family="sans-serif" font-weight="700" fill="#9cc1ff"><text x="86" y="40" font-size="14">z</text><text x="96" y="26" font-size="18">Z</text></g>` : '';
  const cls = `av av-${pose}${opt.cls ? ' ' + opt.cls : ''}`;
  return `<svg class="${cls}" viewBox="0 0 120 200" ${opt.size ? `width="${opt.size}" height="${opt.size * 200 / 120}"` : ''} role="img" aria-label="${String(opt.label || 'Character').replace(/["<>&]/g, '')}">${legs}${shoes}${torso(L)}${arms}${head}${lap}${zz}</svg>`;
}
// head-and-shoulders crop for small places (header, chat)
function face(look, size = 36){ return svg(look, {pose: 'stand', laptop: false}).replace('viewBox="0 0 120 200"', `viewBox="22 8 76 82" width="${size}" height="${size}"`).replace('class="av av-stand"', 'class="av av-face"'); }

/* ---------- editor ---------- */
const GROUPS = [
  ['gender', 'Gender', 'chips'], ['skin', 'Skin', 'swatch'], ['hairStyle', 'Hair style', 'chips'], ['hair', 'Hair colour', 'swatch'],
  ['eyes', 'Eyes', 'chips'], ['eyeColor', 'Eye colour', 'swatch'], ['brows', 'Eyebrows', 'chips'], ['mouth', 'Mouth', 'chips'],
  ['facial', 'Facial hair', 'chips'], ['glasses', 'Glasses', 'chips'], ['extra', 'Extra', 'chips'], ['top', 'Clothes', 'chips'],
  ['topColor', 'Clothes colour', 'swatch'], ['pants', 'Trousers', 'swatch']
];
function creator(el, look, onChange){
  let L = clean(look);
  const esc = EC.esc || (s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])));
  function render(){
    el.innerHTML = `<div class="avc"><div class="avc-pre">${svg(L, {pose: 'stand', label: 'Your character'})}<button class="btn sm" data-rand type="button">🎲 Random</button></div><div class="avc-opts">${GROUPS.map(([k, label, kind]) => `<div class="avc-g"><div class="avc-l">${label}</div><div class="avc-row" role="radiogroup" aria-label="${label}">${OPTS[k].map(o => { const v = Array.isArray(o) ? o[0] : o; const on = L[k] === v; return kind === 'swatch' ? `<button type="button" class="sw" role="radio" aria-checked="${on}" aria-label="${label} ${v}" data-k="${k}" data-v="${v}" style="background:${v}"></button>` : `<button type="button" class="chipb" role="radio" aria-checked="${on}" data-k="${k}" data-v="${esc(v)}">${esc(o[1])}</button>`; }).join('')}</div></div>`).join('')}</div></div>`;
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (b){ L[b.dataset.k] = b.dataset.v; if (b.dataset.k === 'gender'){ if (b.dataset.v === 'female' && ['short', 'buzz', 'spiky', 'side'].includes(L.hairStyle)){ L.hairStyle = 'long'; L.facial = 'none'; } if (b.dataset.v === 'male' && ['long', 'bun', 'bob', 'ponytail', 'braids'].includes(L.hairStyle)) L.hairStyle = 'short'; } }
    else if (e.target.closest('[data-rand]')) L = random();
    else return;
    const sc = el.querySelector('.avc-opts') ? el.querySelector('.avc-opts').scrollTop : 0;
    render(); const o = el.querySelector('.avc-opts'); if (o) o.scrollTop = sc;
    onChange && onChange(Object.assign({}, L));
  });
  render();
  return {get: () => Object.assign({}, L)};
}
EC.avatar = {svg, face, creator, OPTS, DEF, random, clean};
})();
