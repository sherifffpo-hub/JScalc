/* Developer Tools screen: programmer calculator, IEEE 754 / Q format, encoders, checksums, embedded helpers,
   expression -> code; and EC.codeView, the code export window used by the logic, circuit, graph, solver and K-map screens. */
(function(){
'use strict';
const {$, esc, fmt} = EC, D = EC.dev;
const v = $('#v-dev');
const TABS = [['prog', 'Programmer'], ['float', 'IEEE 754 & Q'], ['enc', 'Encode'], ['hash', 'Checksums'], ['emb', 'Embedded'], ['code', 'Expression → Code']];
const S = Object.assign({tab: 'prog', px: '0x2A', pw: 32, ps: true, fx: '0.1', fw: 32, qm: 0, qn: 15, qs: true, qx: '0.5', qr: '0x4000',
  et: 'Hello, JScalc! مرحبا 😀', em: 'b64e', ht: '123456789', hm: 'text', cw: 16, cp: '0x1021', ci: '0xFFFF', cri: false, cro: false, cx: '0x0000',
  emb: 'adc', ab: 10, avr: '5', avi: '2.5', aco: '512', asc: 'pow', dvi: '12', dva: '3.3', dvs: 'E24', dvz: '10k', dvo: '24',
  tk: 'stm16', tc: '72M', tf: '20k', td: '50', tm: 'edge', uk: 'avr', uc: '16M', ub: '115200', lvs: '5', lvf: '2.0', li: '20m', ln: '1', ls: 'E24',
  iv: '3.3', icb: '200p', im: 'fast', is: 'E24', cx0: '1', cl: 'python', ce: 'f(x) = x^3 - 2x + 1\ng(x) = exp(-x/2)*sin(3x)\ncos(x) = x'}, EC.store.get('dev', {}));
const save = () => EC.store.set('dev', S);
v.innerHTML = `<div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${k === S.tab}">${l}</button>`).join('')}</div><div class="scroll" style="flex:1" id="dbody"></div>`;
const body = $('#dbody');

/* ---------- small helpers ---------- */
const PFX = {p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9};
// "16 MHz", "4.7k", "20m", "200pF", "1e-3" -> number
function num(s){
  const t = String(s == null ? '' : s).trim().replace(/[−–]/g, '-').replace(/\s*(hz|baud|bps|ohms?|Ω|v|a|f|s|w)$/i, '').replace(/\s+/g, '');
  const m = t.match(/^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)([pnuµmkKMG]?)$/);
  if (m) return +m[1] * (m[2] ? PFX[m[2]] : 1);
  try{ const r = +EC.evaluate(t); if (isFinite(r)) return r; }catch(e){}
  return NaN;
}
const U = (x, un) => { if (!isFinite(x)) return '—'; const e = fmt.eng(x, true); if (e == null) return fmt.num(x) + (un ? ' ' + un : ''); return /\s/.test(e) ? e + un : e + ' ' + un; };
const pct = x => (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(x && Math.abs(x) < 1e-3 ? 4 : 3) + ' %';
const field = (label, id, val, extra = '') => `<label class="field">${label}<input class="inp" id="${id}" value="${esc(val)}" autocomplete="off" spellcheck="false" ${extra}></label>`;
const sel = (label, id, opts, cur) => `<label class="field">${label}<select class="inp" id="${id}">${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const chips = (attr, opts, cur) => opts.map(([k, l]) => `<button class="btn sm" data-${attr}="${esc(k)}" aria-pressed="${String(k) === String(cur)}">${esc(l)}</button>`).join('');
const err = e => `<span class="err">${esc(e.message || e)}</span>`;
async function copy(text, btn){
  let ok = false;
  try{ await navigator.clipboard.writeText(text); ok = true; }
  catch(e){ const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try{ ok = document.execCommand('copy'); }catch(x){} t.remove(); }
  if (btn){ const o = btn.dataset.lbl || btn.textContent; btn.dataset.lbl = o; btn.textContent = ok ? 'Copied ✓' : 'Copy failed'; setTimeout(() => { btn.textContent = o; }, 1500); }
  return ok;
}
function download(name, text){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: 'text/plain'})); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
// one delegated listener for [data-copy] buttons: the text sits in the element named by data-copy
body.addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (b){ const el = $('#' + b.dataset.copy); if (el) copy(el.value != null && el.tagName !== 'PRE' && el.tagName !== 'DIV' ? el.value : el.textContent, b); } });
const live = (ids, fn) => ids.forEach(id => { const el = $('#' + id); if (el) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', fn); });

/* ---------- Programmer ---------- */
function prog(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Programmer calculator</h3>
  ${field('Number or C-style expression (0x, 0b, 0o, \'A\'; + − * / % & | ^ ~ &lt;&lt; &gt;&gt; &gt;&gt;&gt; **)', 'dpx', S.px)}
  <div class="row" style="margin-top:8px"><span class="mut">Width</span>${chips('pw', [[8, '8'], [16, '16'], [32, '32'], [64, '64']], S.pw)}</div>
  <div class="row" style="margin-top:8px">${chips('ps', [[1, 'Signed'], [0, 'Unsigned']], S.ps ? 1 : 0)}</div>
  <p class="mut" style="font-size:13px;margin:10px 0 0">Functions: rol(x, n) · ror(x, n) · popcnt · clz · ctz · bswap · rev · parity · bit(x, n) · set / clr / tog(x, n) · abs · min · max. Words work too: and, or, xor, not, shl, shr, mod.</p></div>
  <div class="card"><h3>Result</h3><div class="res" id="dpo"></div></div>
  <div class="card" style="grid-column:1/-1"><h3>Bits <span class="mut" style="text-transform:none;letter-spacing:0">(tap a bit to flip it)</span></h3><div class="bits" id="dpb"></div></div></div>`;
  const go = () => {
    S.px = $('#dpx').value; save();
    const o = $('#dpo'), bb = $('#dpb');
    try{
      const r = D.progEval(S.px, S.pw, S.ps), f = D.progFormat(r.u, S.pw);
      const row = (k, v, id) => `<div class="kv"><span class="mut">${k}</span><b id="${id}">${esc(v)}</b><button class="btn sm" data-copy="${id}" aria-label="Copy ${k}">Copy</button></div>`;
      o.innerHTML = [row('HEX', '0x' + f.hexg.replace(/ /g, '_'), 'dph'), row(S.ps ? 'DEC' : 'DEC (unsigned)', S.ps ? f.sdec : f.dec, 'dpd'), row(S.ps ? 'DEC unsigned' : 'DEC signed', S.ps ? f.dec : f.sdec, 'dpd2'), row('OCT', '0o' + f.oct, 'dpo8'), row('BIN', f.bing, 'dpbin'),
        row('Bytes (LE)', f.bytesLE.map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(' '), 'dple'), row('Bytes (BE)', f.bytesBE.map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(' '), 'dpbe'),
        row('ASCII', f.ascii, 'dpa'), row('Set bits', String(f.pop), 'dppop')].join('') +
        (r.over ? `<p class="err" style="margin:8px 0 0">A number is wider than ${S.pw} bits: only the low ${S.pw} bits are kept.</p>` : '') +
        (r.ovf ? `<p class="err" style="margin:8px 0 0">Overflow: the true result does not fit in ${S.pw}-bit ${S.ps ? 'signed' : 'unsigned'} and wrapped around.</p>` : '');
      bb.innerHTML = Array.from({length: Math.ceil(S.pw / 16)}, (_, rr) => `<div class="bitrow">${Array.from({length: Math.min(16, S.pw)}, (_, c) => { const i = S.pw - 1 - (rr * 16 + c), on = (r.u >> BigInt(i)) & 1n;
        return `<button class="bitc ${on ? 'on' : ''}" data-bit="${i}" aria-pressed="${!!on}" aria-label="Bit ${i}">${on}<i>${i}</i></button>`; }).join('')}</div>`).join('');
      bb.dataset.u = r.u.toString();
    }catch(e){ o.innerHTML = err(e); bb.innerHTML = ''; }
  };
  $('#dpx').addEventListener('input', go);
  body.querySelector('.card').addEventListener('click', e => {
    const w = e.target.closest('[data-pw]'), s = e.target.closest('[data-ps]');
    if (w){ S.pw = +w.dataset.pw; body.querySelectorAll('[data-pw]').forEach(x => x.setAttribute('aria-pressed', x === w)); go(); }
    if (s){ S.ps = s.dataset.ps === '1'; body.querySelectorAll('[data-ps]').forEach(x => x.setAttribute('aria-pressed', x === s)); go(); }
  });
  $('#dpb').addEventListener('click', e => {
    const b = e.target.closest('[data-bit]'); if (!b || !$('#dpb').dataset.u) return;
    const u = BigInt($('#dpb').dataset.u) ^ (1n << BigInt(b.dataset.bit));
    $('#dpx').value = '0x' + u.toString(16).toUpperCase(); go();
  });
  go();
}

/* ---------- IEEE 754 and Q ---------- */
function float(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>IEEE 754 floating point</h3>
  ${field('Decimal number, inf, nan, or the raw bits in hex (0x3DCCCCCD)', 'dfx', S.fx)}
  <div class="row" style="margin-top:8px">${chips('fw', [[16, 'half (16)'], [32, 'float (32)'], [64, 'double (64)']], S.fw)}</div>
  <div class="fstrip" id="dfs" style="margin-top:12px"></div>
  <p class="mut" style="font-size:13px;margin:8px 0 0"><span class="lg s">■</span> sign · <span class="lg e">■</span> exponent · <span class="lg m">■</span> fraction — tap a bit to flip it.</p></div>
  <div class="card"><h3>Stored value</h3><div class="res" id="dfo"></div></div>
  <div class="card"><h3>Fixed point Q format</h3>
  <div class="row"><label class="field" style="flex:1">Integer bits m <input class="inp" id="dqm" value="${esc(S.qm)}" inputmode="numeric"></label><label class="field" style="flex:1">Fraction bits n <input class="inp" id="dqn" value="${esc(S.qn)}" inputmode="numeric"></label></div>
  <div class="row" style="margin-top:8px">${chips('qs', [[1, 'Signed Qm.n'], [0, 'Unsigned UQm.n']], S.qs ? 1 : 0)}</div>
  <div class="row" style="margin-top:8px"><div style="flex:1">${field('Value → raw', 'dqx', S.qx)}</div><div style="flex:1">${field('Raw (hex or decimal) → value', 'dqr', S.qr)}</div></div></div>
  <div class="card"><h3>Q result</h3><div class="res" id="dqo"></div></div></div>`;
  const go = () => {
    S.fx = $('#dfx').value; save();
    const o = $('#dfo'), st = $('#dfs');
    try{
      const r = D.ieee(S.fx, S.fw), F = r.F, lim = D.ieeeLimits(S.fw);
      const bits = r.bits.toString(2).padStart(S.fw, '0');
      st.innerHTML = bits.split('').map((b, i) => `<button class="fb ${i === 0 ? 's' : i <= F.e ? 'e' : 'm'} ${b === '1' ? 'on' : ''}" data-fb="${S.fw - 1 - i}" aria-label="Bit ${S.fw - 1 - i}">${b}</button>`).join('');
      st.dataset.bits = r.bits.toString();
      const g = x => x == null ? '—' : x;
      o.innerHTML = esc([
        `Format    ${r.name}`, `Hex       0x${r.hex}`, `Bytes     ${r.bytesBE.map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(' ')} (big endian)`, `Class     ${r.cls}`,
        `Sign      ${r.sign}  (${r.sign ? '−' : '+'})`, `Exponent  ${r.eBits} = ${r.expRaw}${r.exp != null ? `  → 2^${r.exp}${r.cls === 'subnormal' ? ' (subnormal)' : ''}` : ''}`,
        `Fraction  ${r.mantBin}`, '', `Stored    ${r.exact}`,
        r.err != null ? `Error     ${fmt.num(r.err)}${r.rel ? `   (relative ${r.rel.toExponential(3)})` : ''}` : null,
        isFinite(r.ulp) ? `ULP       ${r.ulp.toExponential(6)}` : null,
        `Next up   ${g(fmt.num(r.next))}`, `Next down ${g(fmt.num(r.prev))}`, '',
        `Largest   ${lim.max.toExponential(6)}`, `Smallest normal     ${lim.minNormal.toExponential(6)}`, `Smallest subnormal  ${lim.minSub.toExponential(6)}`, `Machine epsilon     ${lim.eps.toExponential(6)}  (~${lim.digits.toFixed(2)} decimal digits)`
      ].filter(x => x != null).join('\n'));
    }catch(e){ o.innerHTML = err(e); st.innerHTML = ''; }
  };
  const qgo = () => {
    S.qm = $('#dqm').value; S.qn = $('#dqn').value; S.qx = $('#dqx').value; S.qr = $('#dqr').value; save();
    const o = $('#dqo');
    try{
      const m = parseInt(S.qm, 10), n = parseInt(S.qn, 10); if (!(m >= 0 && n >= 0)) throw new Error('m and n are whole numbers ≥ 0');
      const x = num(S.qx), q = isFinite(x) ? D.qfmt(x, m, n, S.qs) : null, b = S.qr.trim() ? D.qFromRaw(S.qr, m, n, S.qs) : null;
      o.innerHTML = esc([`${S.qs ? 'Q' : 'UQ'}${m}.${n}: ${S.qs ? 1 + m + n : m + n} bits, step 2^−${n} = ${(2 ** -n).toPrecision(6)}`,
        q ? `Range     ${fmt.num(q.min)} … ${fmt.num(q.max)}` : '',
        q ? `\n${fmt.num(x)} → raw ${q.raw}  =  0x${q.hex}\nbinary    ${q.bin}\nback      ${fmt.num(q.back)}   (error ${fmt.num(q.err)})${q.sat ? '\n⚠ saturated: the value is outside the range' : ''}` : 'Type a value to convert',
        b ? `\nraw ${S.qr.trim()} → ${fmt.num(b.value)}  (integer ${b.raw})` : ''].join('\n'));
    }catch(e){ o.innerHTML = err(e); }
  };
  $('#dfx').addEventListener('input', go); live(['dqm', 'dqn', 'dqx', 'dqr'], qgo);
  body.addEventListener('click', e => {
    const w = e.target.closest('[data-fw]'), q = e.target.closest('[data-qs]'), fb = e.target.closest('[data-fb]');
    if (w){ S.fw = +w.dataset.fw; body.querySelectorAll('[data-fw]').forEach(x => x.setAttribute('aria-pressed', x === w)); go(); }
    if (q){ S.qs = q.dataset.qs === '1'; body.querySelectorAll('[data-qs]').forEach(x => x.setAttribute('aria-pressed', x === q)); qgo(); }
    if (fb && $('#dfs').dataset.bits){ const b = BigInt($('#dfs').dataset.bits) ^ (1n << BigInt(fb.dataset.fb)); $('#dfx').value = '0x' + b.toString(16).toUpperCase().padStart(S.fw / 4, '0'); go(); }
  });
  go(); qgo();
}

/* ---------- Encode ---------- */
const MODES = [['b64e', 'Text → Base64'], ['b64d', 'Base64 → text'], ['b64ue', 'Text → Base64URL'], ['urle', 'URL encode'], ['urld', 'URL decode'], ['hexe', 'Text → hex bytes'], ['hexd', 'Hex bytes → text'], ['he', 'HTML escape'], ['hd', 'HTML unescape'], ['cp', 'Unicode code points']];
function encode(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Encode / decode</h3>
  ${sel('Conversion', 'dem', MODES, S.em)}
  <label class="field" style="margin-top:8px">Input<textarea class="inp" id="det" rows="5" spellcheck="false">${esc(S.et)}</textarea></label>
  <div class="row" style="margin-top:8px"><button class="btn sm" id="deswap">Use output as input</button></div></div>
  <div class="card"><h3>Output</h3><textarea class="inp res" id="deo" rows="6" readonly spellcheck="false"></textarea><div class="row" style="margin-top:8px"><button class="btn sm" data-copy="deo">Copy</button><span class="mut" id="den" style="font-size:13px"></span></div></div>
  <div class="card" style="grid-column:1/-1"><h3>Hex dump of the input (UTF-8)</h3><pre class="res code" id="dehx"></pre></div>
  <div class="card" style="grid-column:1/-1"><details><summary><b>ASCII table</b> <span class="mut">0–127</span></summary><div class="scroll" style="max-height:60vh;margin-top:8px"><table class="t asc"><thead><tr><th>Dec</th><th>Hex</th><th>Oct</th><th>Binary</th><th>Char</th><th>Dec</th><th>Hex</th><th>Oct</th><th>Binary</th><th>Char</th></tr></thead><tbody>${
    Array.from({length: 64}, (_, i) => [i, i + 64].map(c => `<td>${c}</td><td>${c.toString(16).toUpperCase().padStart(2, '0')}</td><td>${c.toString(8).padStart(3, '0')}</td><td>${c.toString(2).padStart(7, '0')}</td><td><b>${esc(D.asciiName(c))}</b></td>`).join('')).map(r => `<tr>${r}</tr>`).join('')}</tbody></table></div></details></div></div>`;
  const go = () => {
    S.et = $('#det').value; S.em = $('#dem').value; save();
    const t = S.et, o = $('#deo'), n = $('#den'); let out = '';
    try{
      switch (S.em){
        case 'b64e': out = D.b64encode(D.utf8(t)); break;
        case 'b64ue': out = D.b64encode(D.utf8(t), true); break;
        case 'b64d': out = D.fromUtf8(D.b64decode(t)); break;
        case 'urle': out = encodeURIComponent(t); break;
        case 'urld': out = decodeURIComponent(t.replace(/\+/g, ' ')); break;
        case 'hexe': out = D.bytesToHex(D.utf8(t)); break;
        case 'hexd': out = D.fromUtf8(D.hexToBytes(t)); break;
        case 'he': out = D.htmlEscape(t); break;
        case 'hd': out = D.htmlUnescape(t); break;
        case 'cp': out = D.codepoints(t).map(c => `${c.u.padEnd(8)} ${JSON.stringify(c.ch).padEnd(6)} UTF-8: ${c.utf8.padEnd(12)} UTF-16: ${c.utf16.padEnd(10)} ${c.esc}`).join('\n'); break;
      }
      o.value = out; o.classList.remove('bad');
      n.textContent = `${Array.from(t).length} characters · ${D.utf8(t).length} bytes in → ${out.length} characters out`;
    }catch(e){ o.value = e.message; o.classList.add('bad'); n.textContent = ''; }
    $('#dehx').textContent = D.hexdump(D.utf8(t).slice(0, 4096)) + (D.utf8(t).length > 4096 ? '\n… (first 4 KiB)' : '');
  };
  live(['det', 'dem'], go);
  $('#deswap').addEventListener('click', () => { const o = $('#deo').value; const back = {b64e: 'b64d', b64d: 'b64e', urle: 'urld', urld: 'urle', hexe: 'hexd', hexd: 'hexe', he: 'hd', hd: 'he', b64ue: 'b64d'}[S.em]; $('#det').value = o; if (back) $('#dem').value = back; go(); });
  go();
}

/* ---------- Checksums ---------- */
function hash(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Data</h3>
  <div class="row">${chips('hm', [['text', 'Text (UTF-8)'], ['hex', 'Hex bytes']], S.hm)}</div>
  <label class="field" style="margin-top:8px">${S.hm === 'hex' ? 'Bytes, e.g. 01 03 00 00 00 0A (a Modbus request)' : 'Text'}<textarea class="inp" id="dht" rows="4" spellcheck="false">${esc(S.ht)}</textarea></label>
  <p class="mut" id="dhn" style="font-size:13px;margin:8px 0 0"></p></div>
  <div class="card"><h3>Custom CRC</h3>
  <div class="row"><label class="field" style="flex:1">Width ${`<select class="inp" id="dcw">${[8, 16, 32].map(w => `<option ${S.cw === w ? 'selected' : ''}>${w}</option>`).join('')}</select>`}</label><div style="flex:1">${field('Polynomial', 'dcp', S.cp)}</div></div>
  <div class="row" style="margin-top:8px"><div style="flex:1">${field('Init', 'dci', S.ci)}</div><div style="flex:1">${field('XorOut', 'dcx', S.cx)}</div></div>
  <div class="row" style="margin-top:8px"><label class="row"><input type="checkbox" id="dcri" ${S.cri ? 'checked' : ''}> RefIn</label><label class="row"><input type="checkbox" id="dcro" ${S.cro ? 'checked' : ''}> RefOut</label></div>
  <div class="res" id="dco" style="margin-top:8px"></div></div>
  <div class="card" style="grid-column:1/-1"><h3>Results</h3><div class="scroll"><table class="t" style="width:100%"><thead><tr><th style="text-align:start">Algorithm</th><th style="text-align:start">Value</th><th style="text-align:start">Note</th><th></th></tr></thead><tbody id="dho"></tbody></table></div></div></div>`;
  const bytes = () => S.hm === 'hex' ? D.hexToBytes(S.ht) : D.utf8(S.ht);
  const hx = (x, w) => '0x' + (x >>> 0).toString(16).toUpperCase().padStart(w / 4, '0');
  const go = () => {
    S.ht = $('#dht').value; save();
    const o = $('#dho');
    try{
      const b = bytes(); $('#dhn').textContent = `${b.length} bytes`;
      const rows = D.CRCS.map(c => { const v = D.crc(b, c); return [c.name, hx(v, c.w), c.le ? `sent low byte first: ${D.bytesToHex([v & 255, v >> 8])}` : `check("123456789") = ${hx(c.check, c.w)}`]; });
      rows.push(['Adler-32', hx(D.adler32(b), 32), 'zlib'], ['Fletcher-16', hx(D.fletcher16(b), 16), ''], ['Sum (8-bit)', hx(D.sum8(b), 8), 'all bytes added, mod 256'], ['XOR (8-bit)', hx(D.xor8(b), 8), 'NMEA style'],
        ['LRC (two’s complement)', hx(D.lrc(b), 8), 'Modbus ASCII, Intel HEX'], ['Internet checksum', hx(D.inet16(b), 16), 'RFC 1071 (IP, UDP, TCP)'],
        ['MD5', D.md5(b), 'not for security'], ['SHA-1', D.sha1(b), 'not for security'], ['SHA-256', D.sha256(b), '']);
      o.innerHTML = rows.map(([n, v, note], i) => `<tr><td style="text-align:start;font-family:inherit">${esc(n)}</td><td style="text-align:start;word-break:break-all"><b id="dhv${i}">${esc(v)}</b></td><td class="mut" style="text-align:start;font-family:inherit;font-size:13px">${esc(note)}</td><td><button class="btn sm" data-copy="dhv${i}" aria-label="Copy ${esc(n)}">Copy</button></td></tr>`).join('');
    }catch(e){ o.innerHTML = `<tr><td colspan="4">${err(e)}</td></tr>`; $('#dhn').textContent = ''; }
    cgo();
  };
  const cgo = () => {
    S.cw = +$('#dcw').value; S.cp = $('#dcp').value; S.ci = $('#dci').value; S.cx = $('#dcx').value; S.cri = $('#dcri').checked; S.cro = $('#dcro').checked; save();
    const o = $('#dco');
    try{
      const P = {w: S.cw, poly: Number(D.parseInteger(S.cp)), init: Number(D.parseInteger(S.ci)), xorout: Number(D.parseInteger(S.cx)), refin: S.cri, refout: S.cro};
      const v = D.crc(bytes(), P), chk = D.crc(D.utf8('123456789'), P), known = D.CRCS.find(c => c.w === P.w && c.poly === P.poly && c.init === P.init && c.xorout === P.xorout && c.refin === P.refin && c.refout === P.refout);
      o.innerHTML = esc(`CRC = ${hx(v, P.w)}\ncheck("123456789") = ${hx(chk, P.w)}${known ? `\n= ${known.name}` : ''}`);
    }catch(e){ o.innerHTML = err(e); }
  };
  $('#dht').addEventListener('input', go); live(['dcw', 'dcp', 'dci', 'dcx', 'dcri', 'dcro'], cgo);
  ['dcri', 'dcro'].forEach(id => $('#' + id).addEventListener('change', cgo));
  body.querySelector('.card').addEventListener('click', e => { const b = e.target.closest('[data-hm]'); if (b){ S.hm = b.dataset.hm; save(); hash(); } });
  go();
}

/* ---------- Embedded ---------- */
const EMB = [['adc', 'ADC / DAC'], ['div', 'Divider for an ADC'], ['tim', 'Timer / PWM'], ['uart', 'UART baud'], ['led', 'LED resistor'], ['i2c', 'I²C pull-up']];
function emb(){
  body.innerHTML = `<div class="pad" style="padding-bottom:0"><div class="row" role="group" aria-label="Embedded tool">${chips('emb', EMB, S.emb)}</div></div><div id="debody"></div>`;
  body.querySelector('[role=group]').addEventListener('click', e => { const b = e.target.closest('[data-emb]'); if (b){ S.emb = b.dataset.emb; save(); emb(); } });
  ({adc, div: divider, tim: timer, uart, led, i2c})[S.emb]();
}
const card2 = (title, inputs, outId) => `<div class="sgrid"><div class="card"><h3>${title}</h3>${inputs}</div><div class="card"><h3>Result</h3><div class="res" id="${outId}"></div></div></div>`;
function adc(){
  $('#debody').innerHTML = card2('ADC / DAC', `<div class="row"><label class="field" style="flex:1">Bits <input class="inp" id="eab" value="${esc(S.ab)}" inputmode="numeric"></label><div style="flex:1">${field('Vref (full scale)', 'eavr', S.avr)}</div></div>
    <div class="row" style="margin-top:8px"><div style="flex:1">${field('Input voltage → code', 'eavi', S.avi)}</div><div style="flex:1">${field('Code → voltage', 'eaco', S.aco)}</div></div>
    <div style="margin-top:8px">${sel('Step convention', 'easc', [['pow', 'LSB = Vref / 2ᴺ (most datasheets)'], ['max', 'LSB = Vref / (2ᴺ − 1)']], S.asc)}</div>`, 'eao');
  const go = () => {
    S.ab = $('#eab').value; S.avr = $('#eavr').value; S.avi = $('#eavi').value; S.aco = $('#eaco').value; S.asc = $('#easc').value; save();
    try{
      const bits = parseInt(S.ab, 10); if (!(bits >= 1 && bits <= 32)) throw new Error('Bits must be 1…32');
      const vr = num(S.avr); if (!(vr > 0)) throw new Error('Vref must be positive');
      const r = D.adc({bits, vref: vr, vin: S.avi.trim() ? num(S.avi) : null, code: S.aco.trim() ? num(S.aco) : null, scale: S.asc});
      $('#eao').innerHTML = esc([`Steps        ${r.steps} (codes 0 … ${r.steps - 1})`, `LSB          ${U(r.lsb, 'V')}`, `Ideal SNR    ${r.snr.toFixed(2)} dB  (6.02·N + 1.76)`,
        r.code != null ? `\n${U(num(S.avi), 'V')} → code ${r.code}  =  0x${r.code.toString(16).toUpperCase()}${r.clip ? '   ⚠ outside the range, clipped' : ''}\ncode means  ${U(r.vq, 'V')}   (quantisation error ${U(r.qerr, 'V')})` : '',
        r.vout != null ? `\ncode ${r.codeIn} → ${U(r.vout, 'V')}` : '',
        `\nC:  uint16_t code = (uint16_t)(v / ${+r.lsb.toPrecision(8)}f);\n    float v = code * ${+r.lsb.toPrecision(8)}f;`].join('\n'));
    }catch(e){ $('#eao').innerHTML = err(e); }
  };
  live(['eab', 'eavr', 'eavi', 'eaco', 'easc'], go); go();
}
function divider(){
  $('#debody').innerHTML = card2('Voltage divider for an ADC input', `<div class="row"><div style="flex:1">${field('Highest input voltage', 'edvi', S.dvi)}</div><div style="flex:1">${field('ADC full scale (Vref)', 'edva', S.dva)}</div></div>
    <div class="row" style="margin-top:8px"><div style="flex:1">${sel('Resistor series', 'edvs', [['E12', 'E12 (10 %)'], ['E24', 'E24 (5 %)'], ['E96', 'E96 (1 %)']], S.dvs)}</div><div style="flex:1">${field('Max source impedance for the ADC', 'edvz', S.dvz)}</div></div>
    <div style="margin-top:8px">${field('Overvoltage to survive (optional, e.g. 24 V)', 'edvo', S.dvo)}</div>
    <p class="mut" style="font-size:13px;margin:8px 0 0">AVR and most 10-bit ADCs want ≤ 10 kΩ; STM32 depends on the sampling time. R1 is the top resistor, R2 goes to ground.</p>`, 'edvout');
  const go = () => {
    S.dvi = $('#edvi').value; S.dva = $('#edva').value; S.dvs = $('#edvs').value; S.dvz = $('#edvz').value; S.dvo = $('#edvo').value; save();
    try{
      const r = D.divider({vin: num(S.dvi), vadc: num(S.dva), series: S.dvs, zmax: num(S.dvz), vov: S.dvo.trim() ? num(S.dvo) : null});
      if (r.direct){ $('#edvout').textContent = r.note; return; }
      $('#edvout').innerHTML = esc([`R1 (top)     ${U(r.r1, 'Ω')}`, `R2 (bottom)  ${U(r.r2, 'Ω')}`, `Ratio        ${r.k.toFixed(5)}  (Vout = Vin × R2/(R1 + R2))`,
        `At ${U(num(S.dvi), 'V')}: ${U(r.vo, 'V')}  = ${(r.use * 100).toFixed(1)} % of the ADC range`, `Source impedance seen by the ADC  ${U(r.z, 'Ω')}`,
        `Divider current  ${U(r.i, 'A')},  R1 dissipates ${U(r.p1, 'W')}`, `Filter: 100 nF at the pin → f_c = ${U(1 / (2 * Math.PI * r.z * 100e-9), 'Hz')}`,
        r.vov != null ? `\nAt ${U(r.vov, 'V')} the pin would see ${U(r.vovOut, 'V')}${r.vovOut > num(S.dva) ? `: the clamp diodes conduct ${U(r.iclamp, 'A')} through R1${r.iclamp > 1e-3 ? '  ⚠ more than ~1 mA: add a Schottky or Zener clamp' : ' (fine for the internal clamps)'}` : ' (still inside the range)'}` : '',
        `\nIn code:  Vin = adc * Vref / ${2 ** 10} / ${r.k.toFixed(6)}   (10-bit example)`].join('\n'));
    }catch(e){ $('#edvout').innerHTML = err(e); }
  };
  live(['edvi', 'edva', 'edvs', 'edvz', 'edvo'], go); go();
}
function timer(){
  $('#debody').innerHTML = `<div class="sgrid"><div class="card"><h3>Timer / PWM</h3>
    ${sel('Timer', 'etk', Object.entries(D.TIMERS).map(([k, t]) => [k, t.name]), S.tk)}
    <div class="row" style="margin-top:8px"><div style="flex:1">${field('Timer clock', 'etc', S.tc)}</div><div style="flex:1">${field('Wanted frequency', 'etf', S.tf)}</div></div>
    <div class="row" style="margin-top:8px"><div style="flex:1">${field('Duty cycle %', 'etd', S.td)}</div><div style="flex:1">${sel('Mode', 'etm', [['edge', 'Edge aligned'], ['center', 'Center aligned (STM32)']], S.tm)}</div></div></div>
    <div class="card"><h3>Result</h3><div class="res" id="eto"></div></div>
    <div class="card" style="grid-column:1/-1"><h3>Register setup</h3><pre class="res code" id="etcode"></pre><div class="row" style="margin-top:8px"><button class="btn sm" data-copy="etcode">Copy</button></div></div></div>`;
  const go = () => {
    ['tk', 'tc', 'tf', 'td', 'tm'].forEach(k => S[k] = $('#e' + k).value); save();
    try{
      const r = D.timer({fclk: num(S.tc), f: num(S.tf), kind: S.tk, duty: num(S.td) / 100, mode: S.tk.startsWith('stm') ? S.tm : 'edge'});
      $('#eto').innerHTML = esc([r.psc != null ? `PSC          ${r.psc}   (divide by ${r.N})` : `Prescaler    ${r.N}`, `${r.psc != null ? 'ARR' : S.tk === 'pic' ? 'PR2' : 'TOP'}          ${r.top}`,
        `Frequency    ${D.fmtHz(r.fa)}   (error ${pct(r.err)})`, `Period       ${U(r.period, 's')}`, `Resolution   ${r.res.toFixed(2)} bits  (${S.tk === 'pic' ? 4 * r.steps : r.steps} steps)`, `Tick         ${U(r.tick, 's')}`,
        `${r.psc != null ? 'CCR' : S.tk === 'pic' ? 'Duty (10-bit)' : 'OCR'}          ${r.cmp}   → duty ${(r.dutyA * 100).toFixed(3)} %`].join('\n'));
      $('#etcode').textContent = r.code;
    }catch(e){ $('#eto').innerHTML = err(e); $('#etcode').textContent = ''; }
  };
  live(['etk', 'etc', 'etf', 'etd', 'etm'], go); go();
}
function uart(){
  $('#debody').innerHTML = `<div class="sgrid"><div class="card"><h3>UART baud rate</h3>
    ${sel('Microcontroller', 'euk', [['avr', 'AVR (ATmega UBRR)'], ['stm32', 'STM32 USART (BRR)'], ['pic', 'PIC (SPBRG)'], ['8051', '8051 (Timer 1 mode 2)'], ['gen', 'Generic ÷16']], S.uk)}
    <div class="row" style="margin-top:8px"><div style="flex:1">${field('Clock', 'euc', S.uc)}</div><div style="flex:1">${field('Baud rate', 'eub', S.ub)}</div></div>
    <p class="mut" style="font-size:13px;margin:8px 0 0">Keep the error within ±2 % (both ends together must stay under about ±4 %). Crystals like 11.0592 MHz or 14.7456 MHz give 0 %.</p></div>
    <div class="card"><h3>Register values</h3><div class="res" id="euo"></div></div>
    <div class="card" style="grid-column:1/-1"><h3>All common baud rates at this clock</h3><div class="scroll"><table class="t" style="width:100%" id="eut"></table></div></div></div>`;
  const go = () => {
    S.uk = $('#euk').value; S.uc = $('#euc').value; S.ub = $('#eub').value; save();
    try{
      const fc = num(S.uc), r = D.uart({fclk: fc, baud: num(S.ub), kind: S.uk});
      const mark = x => !isFinite(x.err) ? '—' : x.ok ? '✓' : x.marginal ? '⚠ marginal' : '✗ too far';
      $('#euo').innerHTML = esc(r.rows.map(x => `${x.name}\n  ${x.reg}\n  actual ${isFinite(x.actual) ? fmt.num(+x.actual.toPrecision(7)) : '—'} baud, error ${isFinite(x.err) ? pct(x.err) : '—'}  ${mark(x)}${x.note ? '  ' + x.note : ''}`).join('\n\n') + (r.best ? `\n\nBest: ${r.best.name}` : ''));
      $('#eut').innerHTML = `<thead><tr><th>Baud</th>${r.rows.map(x => `<th>${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${D.BAUDS.map(b => { const q = D.uart({fclk: fc, baud: b, kind: S.uk}); return `<tr><td>${b}</td>${q.rows.map(x => `<td class="${x.ok ? '' : 'mut'}">${isFinite(x.err) ? esc(pct(x.err)) + (x.ok ? ' ✓' : x.marginal ? ' ⚠' : ' ✗') : '—'}</td>`).join('')}</tr>`; }).join('')}</tbody>`;
    }catch(e){ $('#euo').innerHTML = err(e); $('#eut').innerHTML = ''; }
  };
  live(['euk', 'euc', 'eub'], go); go();
}
function led(){
  $('#debody').innerHTML = card2('LED series resistor', `<div class="row"><div style="flex:1">${field('Supply voltage', 'elvs', S.lvs)}</div><div style="flex:1">${field('LED forward voltage Vf', 'elvf', S.lvf)}</div></div>
    <div class="row" style="margin-top:8px">${[['Red', 2.0], ['Yellow', 2.1], ['Green', 2.2], ['Blue', 3.1], ['White', 3.1], ['IR', 1.3]].map(([n, vf]) => `<button class="btn sm" data-vf="${vf}">${n} ${vf} V</button>`).join('')}</div>
    <div class="row" style="margin-top:8px"><div style="flex:1">${field('LED current', 'eli', S.li)}</div><label class="field" style="flex:1">LEDs in series <input class="inp" id="eln" value="${esc(S.ln)}" inputmode="numeric"></label><div style="flex:1">${sel('Series', 'els', [['E12', 'E12'], ['E24', 'E24'], ['E96', 'E96']], S.ls)}</div></div>`, 'elo');
  const go = () => {
    S.lvs = $('#elvs').value; S.lvf = $('#elvf').value; S.li = $('#eli').value; S.ln = $('#eln').value; S.ls = $('#els').value; save();
    try{
      const r = D.led({vs: num(S.lvs), vf: num(S.lvf), i: num(S.li), n: Math.max(1, parseInt(S.ln, 10) || 1), series: S.ls});
      $('#elo').innerHTML = esc([`Exact        ${U(r.R, 'Ω')}`, `Use          ${U(r.Rs, 'Ω')} (${S.ls}, next value up)`, `Current      ${U(r.ia, 'A')}`, `Resistor     ${U(r.pr, 'W')} → use ${r.watt ? (r.watt < 1 ? '1/' + Math.round(1 / r.watt) : r.watt) + ' W' : 'a power resistor'} or more`,
        `LED power    ${U(r.pled, 'W')}`, `Efficiency   ${(r.eff * 100).toFixed(0)} % of the supply power reaches the LED${parseInt(S.ln, 10) > 1 ? 's' : ''}`].join('\n'));
    }catch(e){ $('#elo').innerHTML = err(e); }
  };
  live(['elvs', 'elvf', 'eli', 'eln', 'els'], go);
  $('#debody').addEventListener('click', e => { const b = e.target.closest('[data-vf]'); if (b){ $('#elvf').value = b.dataset.vf; go(); } });
  go();
}
function i2c(){
  $('#debody').innerHTML = card2('I²C pull-up resistors', `<div class="row"><div style="flex:1">${field('Bus voltage VDD', 'eiv', S.iv)}</div><div style="flex:1">${field('Bus capacitance (wires + pins)', 'eicb', S.icb)}</div></div>
    <div class="row" style="margin-top:8px"><div style="flex:1">${sel('Speed', 'eim', Object.entries(D.I2C).map(([k, m]) => [k, m.name]), S.im)}</div><div style="flex:1">${sel('Series', 'eis', [['E12', 'E12'], ['E24', 'E24'], ['E96', 'E96']], S.is)}</div></div>
    <p class="mut" style="font-size:13px;margin:8px 0 0">From the I²C specification (NXP UM10204): R<sub>p</sub>(min) = (V<sub>DD</sub> − V<sub>OL</sub>)/I<sub>OL</sub>, R<sub>p</sub>(max) = t<sub>r</sub>/(0.8473·C<sub>b</sub>). Count about 10 pF per device plus the wiring.</p>`, 'eio');
  const go = () => {
    S.iv = $('#eiv').value; S.icb = $('#eicb').value; S.im = $('#eim').value; S.is = $('#eis').value; save();
    try{
      const r = D.i2c({vdd: num(S.iv), cb: num(S.icb), mode: S.im, series: S.is});
      $('#eio').innerHTML = esc([`${r.M.name}: rise time ≤ ${U(r.M.tr, 's')}, sink ${U(r.M.iol, 'A')} at ${r.M.vol} V`, `Rp min       ${U(r.rmin, 'Ω')}`, `Rp max       ${U(r.rmax, 'Ω')}`,
        r.fits ? `\nUse          ${U(r.pick, 'Ω')}\nRise time    ${U(r.tr, 's')}\nLow current  ${U(r.i, 'A')}\n\nAll ${S.is} values that fit: ${r.cand.map(x => U(x, 'Ω')).join(', ')}` : '\n✗ No resistor fits: the bus capacitance is too high for this speed. Shorten the wires, use a slower mode, or add a bus buffer (e.g. P82B715).'].join('\n'));
    }catch(e){ $('#eio').innerHTML = err(e); }
  };
  live(['eiv', 'eicb', 'eim', 'eis'], go); go();
}

/* ---------- Expression -> code ---------- */
const LNAME = {python: 'Python', c: 'C', matlab: 'MATLAB / Octave', javascript: 'JavaScript'}, LFILE = {python: 'jscalc.py', c: 'jscalc.c', matlab: 'jscalc.m', javascript: 'jscalc.js'};
function exprLines(text){ return String(text).split('\n').map(s => s.trim()).filter(Boolean).map((expr, i) => ({expr, name: i ? 'f' + (i + 1) : 'f'})); }
function codeTab(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Expression → code</h3>
  <label class="field">One function or equation per line (f(x) = …, y = …, or an equation like cos(x) = x)<textarea class="inp" id="dce" rows="5" spellcheck="false">${esc(S.ce)}</textarea></label>
  <div class="row" style="margin-top:8px">${chips('cl', Object.entries(LNAME), S.cl)}</div>
  <div style="margin-top:8px">${field('Start value for equations (Newton / fzero)', 'dcx0', S.cx0)}</div>
  <p class="mut" style="font-size:13px;margin:8px 0 0">Every function becomes a real function; an equation is moved to lhs − rhs = 0 and solved with Newton's method (MATLAB: fzero). Trig functions use radians in the code.</p></div>
  <div class="card"><h3 id="dch">Code</h3><pre class="res code" id="dco2" tabindex="0"></pre><div class="row" style="margin-top:8px"><button class="btn sm" data-copy="dco2">Copy</button><button class="btn sm" id="dcdl">Download</button></div></div></div>`;
  const go = () => {
    S.ce = $('#dce').value; S.cx0 = $('#dcx0').value; save();
    const items = exprLines(S.ce);
    try{
      if (!items.length) throw new Error('Type a function or an equation');
      // one equation per program: the first equation is solved, the other lines stay functions
      let seenEq = false;
      const its = items.filter(it => { const isEq = /=/.test(it.expr) && !/^\s*([A-Za-z_]\w*\s*\([^)]*\)|y)\s*=/.test(it.expr); if (isEq && seenEq) return false; if (isEq) seenEq = true; return true; });
      $('#dco2').textContent = D.exprCode(EC.R, its, S.cl, {x0: num(S.cx0)}).code;
      $('#dch').textContent = LNAME[S.cl] + ' code';
    }catch(e){ $('#dco2').innerHTML = err(e); }
  };
  live(['dce', 'dcx0'], go);
  body.querySelector('.card').addEventListener('click', e => { const b = e.target.closest('[data-cl]'); if (b){ S.cl = b.dataset.cl; body.querySelectorAll('[data-cl]').forEach(x => x.setAttribute('aria-pressed', x === b)); go(); } });
  $('#dcdl').addEventListener('click', () => download(LFILE[S.cl], $('#dco2').textContent));
  go();
}

const views = {prog, float, enc: encode, hash, emb, code: codeTab};
v.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  v.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  S.tab = b.dataset.tab; save(); body.scrollTop = 0; views[S.tab]();
});
(views[S.tab] || prog)();

/* ======================================================================
   EC.codeView: export window (tabs per language, options, copy, download)
   spec: {title, note, langs: [{key, label, file}], options: [{key, label, values: [[v, label]]}], render(lang, opts) -> text}
   ====================================================================== */
const box = document.createElement('div');
box.className = 'clib'; box.id = 'codebox'; box.hidden = true;
box.innerHTML = `<div class="clw cvw" role="dialog" aria-modal="true" aria-labelledby="cvt"><div class="clh"><b id="cvt"></b><span class="mut" id="cvn"></span><span style="flex:1"></span><button class="btn sm" id="cvcopy">Copy</button><button class="btn sm" id="cvdl">Download</button><button class="btn sm" id="cvrun" hidden>Open in Coding</button><button class="btn sm" id="cvx" aria-label="Close">✕</button></div>
 <div class="tabs" id="cvtabs" role="tablist"></div><div class="row cvopt" id="cvopt"></div><pre class="code cvpre" id="cvpre" tabindex="0"></pre></div>`;
document.body.appendChild(box);
let spec = null, lang = null, opts = {}, opener = null; const RUNS = {python: ['python', 'main.py'], javascript: ['js', 'main.js']};
function paint(){
  $('#cvtabs').innerHTML = spec.langs.map(l => `<button role="tab" data-l="${l.key}" aria-selected="${l.key === lang}">${esc(l.label)}</button>`).join('');
  $('#cvopt').innerHTML = (spec.options || []).map(o => `<span class="mut">${esc(o.label)}</span>${o.values.map(([k, l]) => `<button class="btn sm" data-o="${o.key}" data-v="${esc(k)}" aria-pressed="${String(opts[o.key]) === String(k)}">${esc(l)}</button>`).join('')}`).join('<span style="width:12px"></span>');
  $('#cvopt').hidden = !(spec.options || []).length;
  let text; try{ text = spec.render(lang, opts); }catch(e){ text = '// ' + e.message; }
  $('#cvpre').textContent = text; $('#cvrun').hidden = !RUNS[lang];
}
EC.codeView = s => {
  spec = s; opener = document.activeElement;
  const mem = EC.store.get('codeview.' + s.id, {});
  lang = s.langs.some(l => l.key === mem.lang) ? mem.lang : s.langs[0].key;
  opts = {}; (s.options || []).forEach(o => { opts[o.key] = mem[o.key] != null && o.values.some(([k]) => String(k) === String(mem[o.key])) ? mem[o.key] : o.values[0][0]; });
  $('#cvt').textContent = s.title; $('#cvn').textContent = s.note || '';
  box.hidden = false; paint(); $('#cvx').focus();
};
const remember = () => EC.store.set('codeview.' + spec.id, Object.assign({lang}, opts));
const close = () => { box.hidden = true; if (opener && opener.focus) opener.focus(); };
$('#cvtabs').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b){ lang = b.dataset.l; remember(); paint(); } });
$('#cvopt').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (b){ opts[b.dataset.o] = b.dataset.v; remember(); paint(); } });
$('#cvcopy').addEventListener('click', e => copy($('#cvpre').textContent, e.currentTarget));
$('#cvdl').addEventListener('click', () => { const l = spec.langs.find(x => x.key === lang); download(l.file, $('#cvpre').textContent); });
$('#cvrun').addEventListener('click', () => { const t = $('#cvpre').textContent, n = spec.title; opener = null; close(); EC.coding.open(RUNS[lang][0], n, {[RUNS[lang][1]]: t}); });
$('#cvx').addEventListener('click', close);
box.addEventListener('click', e => { if (e.target === box) close(); });
document.addEventListener('keydown', e => {
  if (box.hidden) return;
  if (e.key === 'Escape'){ e.preventDefault(); close(); }
  if (e.key === 'Tab'){ // keep focus inside the window
    const f = [...box.querySelectorAll('button,[tabindex="0"]')].filter(x => x.offsetWidth); if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]){ e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]){ e.preventDefault(); f[0].focus(); }
  }
});

/* functions / equations from other screens -> code */
EC.exprCodeView = (items, o = {}) => EC.codeView({id: 'expr', title: o.title || 'Code', note: EC.angle === 'deg' ? 'Trig functions in the code use radians' : (o.note || ''),
  langs: Object.entries(LNAME).map(([k, l]) => ({key: k, label: l, file: LFILE[k]})), render: L => D.exprCode(EC.R, items, L, {x0: o.x0}).code});
/* logic drawing -> Verilog / VHDL / C */
const byLab = (a, b) => a.lab.localeCompare(b.lab, 'en', {numeric: true});
function logicNet(){
  const net = EC.circuit.net(), ins = net.inIds.map(id => ({id})), outs = EC.circuit.get().parts.filter(p => p.t === 'OUT').sort(byLab);
  let mins = null; const n = ins.length;
  if (n <= 10 && outs.length && !EC.lseq.hasMem(net)){
    const ones = outs.map(() => []);
    for (let m = 0; m < (1 << n); m++){ const over = {}; ins.forEach((p, i) => { over[p.id] = (m >> (n - 1 - i)) & 1; }); const V = EC.circuit.sim(over); outs.forEach((p, j) => { if (V[p.id]) ones[j].push(m); }); }
    mins = ones.map(on => EC.logic.minimize(n, on, []));
  }
  return {net, mins};
}
const LOGIC_LANGS = [{key: 'verilog', label: 'Verilog', file: 'circuit.v'}, {key: 'vhdl', label: 'VHDL', file: 'circuit.vhd'}, {key: 'c', label: 'C', file: 'circuit.c'}];
const ccode = $('#ccode');
if (ccode) ccode.addEventListener('click', () => {
  const {net, mins} = logicNet();
  if (!net.outs.length){ EC.toast('Add at least one OUT to export the circuit'); return; }
  const mem = net.gates.filter(EC.lseq.isMem).length;
  EC.codeView({id: 'logic', title: 'Logic circuit → code', note: mem ? `${net.ins.length} inputs · ${net.outs.length} outputs · ${net.gates.length - mem} gates · ${mem} flip-flop${mem > 1 ? 's' : ''} / latches. The test program runs the clock and prints every step` : `${net.ins.length} inputs · ${net.outs.length} outputs · ${net.gates.length} gates`, langs: LOGIC_LANGS,
    options: [{key: 'style', label: 'Style', values: mins ? [['gates', 'Gate by gate'], ['min', 'Minimised'], ] : [['gates', 'Gate by gate']]}],
    render: (L, o) => mem ? EC.lseq.code(net, L, D.idents) : D.logicCode(net, L, o.style === 'min' && mins ? 'min' : 'gates', mins)});
});

/* electric drawing -> SPICE */
const esp = $('#espice');
if (esp) esp.addEventListener('click', () => {
  const C = EC.elec.get();
  if (!C.parts.length){ EC.toast('Draw a circuit first'); return; }
  EC.codeView({id: 'spice', title: 'Circuit → SPICE netlist', note: 'ngspice, LTspice, Qucs-S', langs: [{key: 'spice', label: 'SPICE', file: 'circuit.cir'}],
    options: [{key: 'ctl', label: 'Run block', values: [['1', 'ngspice .control'], ['0', 'None (LTspice)']]}],
    render: (L, o) => D.spice(C, EC.esolve, {control: o.ctl === '1'}).text});
});
EC.devCopy = copy; EC.devDownload = download;
})();
