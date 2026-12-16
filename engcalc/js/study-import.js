/* Study system: import a lecture timetable, an exam timetable or a calendar week in one go.
   Photo / screenshot → OCR on the device (vendor/tesseract, nothing is uploaded); a PDF → its own text (vendor/pdfjs)
   and the cell borders of the drawn page → EC.ttimport reads it →
   an editable preview → courses, weekly classes and midterm / final dates are added. */
(function(){
'use strict';
const {esc} = EC, T = EC.ttimport, db = EC.db;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const COLORS = ['#3d6fd8', '#d84a5b', '#2aa876', '#f2b134', '#7b4fd1', '#1fb5c9', '#ff8a3d', '#e97fb2', '#5d6d7e', '#8b5e3c'];
const TYPES = ['Lecture', 'Lab', 'Tutorial', 'Section', 'Workshop', 'Seminar'];
const EXDEF = {mid: {title: 'Midterm', max: 20, weight: 25}, final: {title: 'Final', max: 40, weight: 40}};
const VEND = () => new URL('vendor/tesseract/', location.href).href;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const key = c => T.codeKey(c);
let ovl = null, R = null, firstDay = 0, worker = null, busy = false;

/* ---------- OCR ---------- */
function loadScript(src){ return new Promise((ok, no) => { if (window.Tesseract) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load the text reader')); document.head.appendChild(s); }); }
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e){ return false; } })();
async function getWorker(progress){
  if (worker) return worker;
  await loadScript(VEND() + 'tesseract.min.js');
  worker = await window.Tesseract.createWorker('eng', 1, {
    workerPath: VEND() + 'worker.min.js', corePath: VEND() + (SIMD ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'),
    langPath: VEND().replace(/\/$/, ''), gzip: true,
    logger: m => { if (progress && m && m.status) progress(m.status, m.progress); }}, {debug_file: '/dev/null'});   // no "Estimating resolution" notes in the console
  return worker;
}
function fileImage(file){
  return new Promise((ok, no) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { ok(im); setTimeout(() => URL.revokeObjectURL(u), 1000); }; im.onerror = () => no(new Error('Not an image')); im.src = u; });
}
// grey, light background, text 2-3× larger: Tesseract reads small screenshot text much better this way
function prep(src, sx, sy, sw, sh, scale, lines, flat){
  const c = document.createElement('canvas'); c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
  const g = c.getContext('2d', {willReadFrequently: true}); g.imageSmoothingQuality = 'high'; g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data, hist = new Uint32Array(256);
  if (flat) flatten(d, c.width, c.height);
  for (let i = 0; i < d.length; i += 4){ const y = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; d[i] = d[i + 1] = d[i + 2] = y; hist[y]++; }
  let n = 0, med = 0; const half = d.length / 8; for (; med < 256; med++){ n += hist[med]; if (n >= half) break; }
  let lo = 0, hi = 255, acc = 0; const cut = d.length / 4 * 0.01;
  for (acc = 0; lo < 255 && acc + hist[lo] < cut; lo++) acc += hist[lo];
  for (acc = 0; hi > 0 && acc + hist[hi] < cut; hi--) acc += hist[hi];
  const inv = med < 128, k = 255 / Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4){ let y = Math.max(0, Math.min(255, (d[i] - lo) * k)); if (inv) y = 255 - y; d[i] = d[i + 1] = d[i + 2] = y; }
  if (lines){ unline(d, c.width, c.height); if (!flat) lightCells(d, c.width, c.height); }   // after flatten() no dark cells are left
  g.putImageData(im, 0, 0); return c;
}
// coloured cells (orange, pink, purple…) turn into mid greys where the text has little contrast. Each pixel is
// measured against the background colour around it (the most common colour of the nearby 8×8 blocks): the cell
// colour becomes white and text of any colour on it becomes dark, white text on purple included.
function flatten(d, W, H){
  const B = 8, bw = Math.ceil(W / B), bh = Math.ceil(H / B), bg = new Float32Array(bw * bh * 3), cnt = new Uint16Array(4096), sum = new Float32Array(4096 * 3);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++){
    const used = [];
    for (let y = by * B; y < Math.min(H, by * B + B); y++) for (let x = bx * B; x < Math.min(W, bx * B + B); x++){
      const i = (y * W + x) * 4, k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4;
      if (!cnt[k]) used.push(k); cnt[k]++; sum[k * 3] += d[i]; sum[k * 3 + 1] += d[i + 1]; sum[k * 3 + 2] += d[i + 2];
    }
    let best = used[0]; for (const k of used) if (cnt[k] > cnt[best]) best = k;
    const o = (by * bw + bx) * 3; bg[o] = sum[best * 3] / cnt[best]; bg[o + 1] = sum[best * 3 + 1] / cnt[best]; bg[o + 2] = sum[best * 3 + 2] / cnt[best];
    for (const k of used){ cnt[k] = 0; sum[k * 3] = sum[k * 3 + 1] = sum[k * 3 + 2] = 0; }
  }
  // the background colours near each block: block colours that fill a good share (3 in 10) of the 5×5 blocks around
  // it; the inside of a thick letter is a few blocks, never that many. A cell edge keeps both cells' colours.
  const near = (o, q) => Math.abs(bg[o] - bg[q]) + Math.abs(bg[o + 1] - bg[q + 1]) + Math.abs(bg[o + 2] - bg[q + 2]) < 36;
  const cands = new Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++){
    const win = []; for (let v = Math.max(0, by - 2); v <= Math.min(bh - 1, by + 2); v++) for (let u = Math.max(0, bx - 2); u <= Math.min(bw - 1, bx + 2); u++) win.push((v * bw + u) * 3);
    const keep = [];
    for (const o of win){ if (keep.some(q => near(o, q))) continue; let n = 0; for (const q of win) if (near(o, q)) n++; if (n >= win.length * 0.3) keep.push(o); }
    cands[by * bw + bx] = keep.length ? keep : [(by * bw + bx) * 3];
  }
  // each pixel's distance from its background, then scaled by the strongest contrast nearby: black on white stays as
  // it is, white letters on purple become black letters, and the soft edges of letters stay soft
  const dist = new Float32Array(W * H), bmax = new Float32Array(bw * bh);
  for (let y = 0; y < H; y++){ const by = (y / B) | 0;
    for (let x = 0; x < W; x++){ const bx = (x / B) | 0, i = (y * W + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
      let e0 = 1e9;
      for (const o of cands[by * bw + bx]){ const e = Math.abs(r - bg[o]) + Math.abs(g - bg[o + 1]) + Math.abs(b - bg[o + 2]); if (e < e0) e0 = e; }
      dist[y * W + x] = e0; if (e0 > bmax[by * bw + bx]) bmax[by * bw + bx] = e0;
    }
  }
  const wmax = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++){ let m = 0;
    for (let v = Math.max(0, by - 3); v <= Math.min(bh - 1, by + 3); v++) for (let u = Math.max(0, bx - 3); u <= Math.min(bw - 1, bx + 3); u++) if (bmax[v * bw + u] > m) m = bmax[v * bw + u];
    wmax[by * bw + bx] = Math.max(m, 200); }
  for (let y = 0; y < H; y++){ const by = (y / B) | 0;
    for (let x = 0; x < W; x++){ const i = (y * W + x) * 4, m = wmax[by * bw + ((x / B) | 0)];
      const val = 255 - 255 * Math.max(0, Math.min(1, (dist[y * W + x] - 12) / (m * 0.6 - 12)));
      d[i] = d[i + 1] = d[i + 2] = val;
    }
  }
}
// table borders confuse the reader (it drops cells next to them): long, thin, straight dark runs are painted white.
// Thin only: a dark header cell with white text on it is no line and stays.
function unline(d, W, H){
  const N = W * H, dk = new Uint8Array(N); for (let p = 0; p < N; p++) dk[p] = d[p * 4] < 150 ? 1 : 0;
  const hl = new Uint16Array(N), vl = new Uint16Array(N);
  for (let y = 0; y < H; y++){ let x = 0; while (x < W){ if (!dk[y * W + x]){ x++; continue; } let e = x; while (e < W && dk[y * W + e]) e++; const L = Math.min(65535, e - x); for (let k = x; k < e; k++) hl[y * W + k] = L; x = e; } }
  for (let x = 0; x < W; x++){ let y = 0; while (y < H){ if (!dk[y * W + x]){ y++; continue; } let e = y; while (e < H && dk[e * W + x]) e++; const L = Math.min(65535, e - y); for (let k = y; k < e; k++) vl[k * W + x] = L; y = e; } }
  const minH = Math.max(60, W * 0.08), minV = Math.max(60, H * 0.08), thin = Math.max(4, Math.round(Math.min(W, H) / 300));
  for (let p = 0; p < N; p++) if (dk[p] && ((hl[p] >= minH && vl[p] <= thin) || (vl[p] >= minV && hl[p] <= thin))){ const q = p * 4; d[q] = d[q + 1] = d[q + 2] = 255; }
}
// a dark cell with light text (a table header, the day column) is turned to dark text on light: the reader
// handles one polarity much better than a page that has both
function lightCells(d, W, H){
  const N = W * H, dk = new Uint8Array(N); for (let p = 0; p < N; p++) dk[p] = d[p * 4] < 110 ? 1 : 0;
  const lab = new Int32Array(N), st = new Int32Array(N), fill = new Uint8Array(N), minA = Math.max(900, N * 0.0015);
  const gap = Math.max(12, Math.round(W * 0.05));
  let id = 0;
  for (let s0 = 0; s0 < N; s0++){
    if (!dk[s0] || lab[s0]) continue;
    id++; let sp = 0, n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0; st[sp++] = s0; lab[s0] = id;
    while (sp){
      const p = st[--sp], x = p % W, y = (p - x) / W; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && dk[p - 1] && !lab[p - 1]){ lab[p - 1] = id; st[sp++] = p - 1; }
      if (x < W - 1 && dk[p + 1] && !lab[p + 1]){ lab[p + 1] = id; st[sp++] = p + 1; }
      if (y > 0 && dk[p - W] && !lab[p - W]){ lab[p - W] = id; st[sp++] = p - W; }
      if (y < H - 1 && dk[p + W] && !lab[p + W]){ lab[p + W] = id; st[sp++] = p + W; }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (n < minA || bw < 24 || bh < 18) continue;          // letters and thin lines are small
    // the region and the light letters inside it, row by row (an L-shaped header + day column stays L-shaped)
    for (let y = y0; y <= y1; y++){
      let last = -1;
      for (let x = x0; x <= x1; x++){ const p = y * W + x; if (lab[p] !== id) continue; if (last >= 0 && x - last > 1 && x - last <= gap) for (let k = last + 1; k < x; k++) fill[y * W + k] = 1; fill[p] = 1; last = x; }
    }
  }
  for (let p = 0; p < N; p++) if (fill[p]){ const q = p * 4; d[q] = d[q + 1] = d[q + 2] = 255 - d[q]; }
}
async function readImage(file, status){
  const im = await fileImage(file), W = im.naturalWidth, H = im.naturalHeight;
  status('Loading the text reader (first time only)…');
  const w = await getWorker((s, p) => status(`${s}${p != null && p < 1 ? ' ' + Math.round(p * 100) + '%' : ''}…`));
  // a calendar week: coloured event blocks on a grid → read each block on its own
  const small = Math.min(1, 1400 / Math.max(W, H)), cw = Math.round(W * small), ch = Math.round(H * small);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0, cw, ch);
  const blocks = T.findBlocks(g.getImageData(0, 0, cw, ch));
  let textRes = null;
  // a table: read the whole picture
  status('Reading the picture…');
  const scale = W < 1700 ? Math.min(2.5, 2400 / W) : 1;
  const page = prep(im, 0, 0, W, H, scale, true);
  // coloured or grey cells: read a flattened copy too (each cell white, its text dark) and keep the better reading
  let colour = 0; { const sd = g.getImageData(0, 0, cw, ch).data; let n = 0, m = 0;
    for (let i = 0; i < sd.length; i += 16){ const r = sd[i], gg = sd[i + 1], b = sd[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = r * 0.299 + gg * 0.587 + b * 0.114; n++; if (mx - mn > 40 || (l > 70 && l < 225)) m++; }
    colour = m / Math.max(1, n); }
  const flatPage = colour > 0.18 ? prep(im, 0, 0, W, H, scale, true, true) : null;
  const o = {today: today(), known: knownCodes(), names: knownNames()};
  // exams with a time count more than ones without (a column the reader lost)
  const score = r => r.slots.length + r.exams.length + 0.5 * r.exams.filter(e => e.from && e.to).length - 0.5 * r.exams.filter(e => !e.from).length + 0.1 * Object.keys(r.names).length;
  const cand = [];
  let words = [];
  // a grid reading: the cell borders on the (colour) picture give each class its real length
  const cc = document.createElement('canvas'); cc.width = Math.round(W * Math.min(1, 2000 / Math.max(W, H))); cc.height = Math.round(H * cc.width / W);
  const cg = cc.getContext('2d', {willReadFrequently: true}); cg.drawImage(im, 0, 0, cc.width, cc.height);
  const cell = T.cellBoxer(cg.getImageData(0, 0, cc.width, cc.height), cc.width / (W * scale));
  async function pass(psm, pg){
    await w.setParameters({tessedit_pageseg_mode: psm});
    const whole = await w.recognize(pg || page, {}, {text: true, blocks: true});
    // rows rebuilt from where the words sit (the reader may go column by column), its own text, or a grid
    const ws = []; for (const b of whole.data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const wd of l.words || []) ws.push(wd);
    const rows = T.linesFromWords(ws);
    const gr = T.parseGrid(ws, Object.assign({}, o, {cell})); gr.grid = true;
    cand.push([T.parseText(rows, o), rows, ws], [T.parseText(whole.data.text, o), whole.data.text, ws], [gr, rows, ws]);
    cand.sort((p, q) => score(q[0]) - score(p[0]));
  }
  await pass('3');
  if (flatPage){ status('Reading the coloured cells…'); await pass('3', flatPage); }
  const best = cand[0][0];
  // a second reading, line by line, when the first one missed times or found little
  if (best.slots.length + best.exams.length < 3 || best.exams.some(e => !e.from || !e.to)){ status('Reading it again, line by line…'); await pass('6'); }
  textRes = cand[0][0];
  const text = cand[0][1];
  words = cand[0][2];
  let blockRes = null;
  if (blocks.length >= 2){
    await w.setParameters({tessedit_pageseg_mode: '6'});
    for (let i = 0; i < blocks.length; i++){
      const b = blocks[i]; status(`Reading block ${i + 1} of ${blocks.length}…`);
      const x = b.x0 / small + 3, y = b.y0 / small + 1, bw = (b.w / small) - 4, bh = (b.h / small) - 2;
      const r = await w.recognize(prep(im, x, y, bw, bh, Math.max(1.5, Math.min(4, 420 / bw))));
      b.text = r.data.text;
    }
    blockRes = T.fromBlocks(blocks, cw, {firstDay, known: knownCodes()});
    blockRes.calendar = true;
  }
  const n = r => r ? r.slots.length + r.exams.length : 0;
  const res = n(blockRes) > n(textRes) ? blockRes : textRes;
  res.words = words.map(w => ({text: w.text, bbox: w.bbox}));
  res.raw = res === textRes ? text : blocks.map(b => b.text.trim()).filter(Boolean).join('\n\n');
  return res;
}
// a PDF from the university site: its own text (no OCR, exact) with the cell borders from the rendered page;
// a scanned PDF (pictures only) goes through the picture reader page by page
let pdfjs = null;
async function readPdf(file, status){
  status('Loading the PDF reader (first time only)…');
  if (!pdfjs){ pdfjs = await import(new URL('vendor/pdfjs/pdf.min.mjs', location.href).href); pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', location.href).href; }
  const doc = await pdfjs.getDocument({data: new Uint8Array(await file.arrayBuffer())}).promise;
  const o = {today: today(), known: knownCodes(), names: knownNames()}, N = Math.min(doc.numPages, 40), out = [];
  const pages = [];
  for (let n = 1; n <= N; n++){
    status(`Reading page ${n} of ${N}…`);
    const pg = await doc.getPage(n), vp = pg.getViewport({scale: 2}), tc = await pg.getTextContent();
    const ws = T.wordsFromPdf(tc.items, vp.transform);
    const render = async () => { const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const g = c.getContext('2d', {willReadFrequently: true}); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({canvasContext: g, viewport: vp}).promise; return c; };
    if (ws.length < 12){
      // no text layer: read the page as a picture
      const c = await render(), blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
      out.push(await readImage(new File([blob], file.name + '-' + n + '.png', {type: 'image/png'}), status));
      continue;
    }
    let r = T.parseWords(ws, o);
    if (r.grid && r.slots.length){ const c = await render(); const g = T.parseWords(ws, Object.assign({}, o, {cell: T.cellBoxer(c.getContext('2d').getImageData(0, 0, c.width, c.height), 1)})); if (g.slots.length >= r.slots.length) r = g; }
    pages.push(T.linesFromWords(ws)); out.push(r);
  }
  // an exam list whose date lines run over several pages: read the pages as one text too
  if (pages.length > 1){
    const all = T.parseText(pages.join('\n'), o), n = rs => rs.reduce((a, r) => a + r.slots.length + r.exams.length, 0);
    if (all.slots.length + all.exams.length > n(out)){ all.raw = pages.join('\n'); return [all]; }
  }
  if (doc.numPages > N) status(`Only the first ${N} pages were read.`);
  return out;
}
function knownNames(){ const m = {}; for (const c of db.all('courses')) if (c.code && c.name) m[c.code] = c.name; return m; }
function knownCodes(){ return db.all('courses').map(c => c.code).filter(Boolean); }

/* ---------- preview ---------- */
function open(){
  close();
  R = null;
  ovl = document.createElement('div'); ovl.className = 'sovl sv tiovl'; ovl.setAttribute('role', 'dialog'); ovl.setAttribute('aria-label', 'Import timetable');
  ovl.innerHTML = `<div class="sovl-in tiin">
    <div class="tihd"><h2>Import timetable</h2><button class="btn sm" data-ticlose aria-label="Close">✕</button></div>
    <p class="mut">Add your whole <b>lecture timetable</b>, <b>exam timetable</b> or <b>calendar week</b> at once: a photo or screenshot, a file (the <b>PDF</b> from the university site, .ics from Google Calendar, .csv, .html, .txt) or text pasted from the university portal. It is read on this device; nothing is uploaded.</p>
    <div class="row tisrc"><label class="btn pri">📷 Photo / screenshot<input type="file" id="tiimg" accept="image/*" multiple hidden></label><label class="btn">📄 PDF / file<input type="file" id="tifile" accept=".pdf,application/pdf,.ics,.csv,.txt,.html,.htm,.tsv,text/*" multiple hidden></label></div>
    <textarea class="inp" id="tipaste" rows="4" placeholder="…or paste the table here (copy the rows from the portal page)" aria-label="Paste the timetable"></textarea>
    <div class="row"><button class="btn" id="tiread">Read the text</button><span class="mut small" id="tistat" role="status" aria-live="polite"></span></div>
    <div id="tiprev"></div>
  </div>`;
  document.body.appendChild(ovl);
  ovl.addEventListener('click', onClick); ovl.addEventListener('change', onChange);
  document.addEventListener('keydown', onKey);       // on the page: after the preview is redrawn the focus may be outside the dialog
  setTimeout(() => { const b = ovl && ovl.querySelector('#tiimg'); if (b) b.parentElement.focus(); }, 30);
}
function onKey(e){ if (e.key === 'Escape' && ovl) close(); }
function close(){ document.removeEventListener('keydown', onKey); if (ovl){ ovl.remove(); ovl = null; } }
const stat = t => { const s = ovl && ovl.querySelector('#tistat'); if (s) s.textContent = t; };
// add a new reading to what is already in the preview (several pictures: classes + midterms + finals)
function merge(res){
  if (!R){ R = {slots: [], exams: [], names: {}, calendar: false}; }
  // codes in a new picture are matched with the ones already read
  const known = knownCodes().concat(R.slots.map(s => s.code), R.exams.map(e => e.code));
  const fix = c => T.snapCode(c, known);
  for (const s of res.slots){ s.code = fix(s.code); if (!R.slots.some(x => key(x.code) === key(s.code) && +x.day === +s.day && x.from === s.from)) R.slots.push(Object.assign({on: true, cal: !!res.calendar}, s)); }
  for (const e of res.exams){ e.code = fix(e.code); if (!R.exams.some(x => key(x.code) === key(e.code) && x.date === e.date)) R.exams.push(Object.assign({on: true}, e)); }
  for (const [c, n] of Object.entries(res.names || {})) R.names[fix(c)] = R.names[fix(c)] || n;
  if (res.calendar && res.slots.length) R.calendar = true;
  if (res.raw) R.raw = ((R.raw || '') + '\n' + res.raw).trim();
  // already in the study system: not ticked
  const D = {courses: db.all('courses'), slots: db.all('slots'), exams: db.all('exams')};
  const cid = c => (D.courses.find(x => key(x.code) === key(c)) || {}).id;
  for (const s of R.slots){ const id = cid(s.code); s.dup = !!(id && D.slots.some(x => x.course === id && +x.day === +s.day && x.from === s.from)); if (s.dup && s.on === true && !s.touched) s.on = false; }
  for (const e of R.exams){ const id = cid(e.code); e.dup = !!(id && D.exams.some(x => x.course === id && x.date === e.date && x.date)); if (e.dup && !e.touched) e.on = false; }
  render();
}
function render(){
  const el = ovl && ovl.querySelector('#tiprev'); if (!el) return;
  const raw = R && R.raw ? `<details class="tiraw"><summary>Text read from the picture</summary><pre>${esc(R.raw)}</pre><button class="btn sm" id="tiedit">Fix this text and read it again</button></details>` : '';
  if (!R || (!R.slots.length && !R.exams.length)){ el.innerHTML = R ? `<p class="warn">No classes or exams found. Try a sharper screenshot (crop it to the table), or paste the text.</p>${raw}` : ''; return; }
  const have = new Set(db.all('courses').map(c => key(c.code)));
  const codes = [...new Set(R.slots.map(s => s.code).concat(R.exams.map(e => e.code)))].sort();
  const newC = codes.filter(c => !have.has(key(c)));
  const dayOpts = d => DAYS.map((n, i) => `<option value="${i}" ${+d === i ? 'selected' : ''}>${n}</option>`).join('');
  const sortS = R.slots.map((s, i) => [s, i]).sort((a, b) => ((+a[0].day - firstDay + 7) % 7) - ((+b[0].day - firstDay + 7) % 7) || (a[0].from < b[0].from ? -1 : 1));
  const on = R.slots.filter(s => s.on).length + R.exams.filter(e => e.on).length;
  el.innerHTML = `
    ${newC.length ? `<div class="tisec"><h3>New courses (${newC.length})</h3><div class="tinew">${newC.map(c => `<label class="field"><b>${esc(c)}</b><input class="inp" data-tiname="${esc(c)}" value="${esc(R.names[c] || '')}" placeholder="Course name" aria-label="Name of ${esc(c)}"></label>`).join('')}</div></div>` : ''}
    ${R.slots.length ? `<div class="tisec"><h3>Weekly classes (${R.slots.length})</h3>
      ${R.calendar && R.slots.some(s => s.cal) ? `<div class="row"><label class="field">The first day column of the calendar picture is<select class="inp" id="tifirst">${dayOpts(firstDay)}</select></label></div>` : ''}
      <div class="titbl" role="table" aria-label="Classes">${sortS.map(([s, i]) => `<div class="tir${s.on ? '' : ' off'}" role="row" data-ti="s${i}">
        <input type="checkbox" data-ton ${s.on ? 'checked' : ''} aria-label="Add this class">
        <input class="inp tic" data-f="code" value="${esc(s.code)}" aria-label="Course">
        <select class="inp" data-f="day" aria-label="Day">${dayOpts(s.day)}</select>
        <input class="inp" type="time" data-f="from" value="${esc(s.from)}" aria-label="From"><input class="inp" type="time" data-f="to" value="${esc(s.to)}" aria-label="To">
        <select class="inp" data-f="type" aria-label="Type">${TYPES.map(t => `<option ${t === s.type ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <input class="inp tirm" data-f="room" value="${esc(s.room || '')}" placeholder="Room" aria-label="Room">${s.dup ? '<span class="mut small">already added</span>' : ''}</div>`).join('')}</div></div>` : ''}
    ${R.exams.length ? `<div class="tisec"><h3>Exams (${R.exams.length})</h3>
      <div class="titbl" role="table" aria-label="Exams">${R.exams.map((e, i) => `<div class="tir${e.on ? '' : ' off'}" role="row" data-ti="e${i}">
        <input type="checkbox" data-ton ${e.on ? 'checked' : ''} aria-label="Add this exam">
        <input class="inp tic" data-f="code" value="${esc(e.code)}" aria-label="Course">
        <select class="inp" data-f="kind" aria-label="Exam">${['mid', 'final'].map(k => `<option value="${k}" ${k === e.kind ? 'selected' : ''}>${EXDEF[k].title}</option>`).join('')}</select>
        <input class="inp" type="date" data-f="date" value="${esc(e.date)}" aria-label="Date">
        <input class="inp" type="time" data-f="from" value="${esc(e.from)}" aria-label="Starts"><input class="inp" type="time" data-f="to" value="${esc(e.to)}" aria-label="Ends">
        <input class="inp tirm" data-f="room" value="${esc(e.room || '')}" placeholder="Room" aria-label="Room">${e.dup ? '<span class="mut small">already added</span>' : ''}</div>`).join('')}</div>
      <p class="mut small">Short exams (about 1½ h) are set as Midterm and long ones (2½ h or more) as Final. Change it if it is wrong.</p></div>` : ''}
    ${raw}
    <div class="row tiact"><button class="btn pri" id="tiadd" ${on ? '' : 'disabled'}>Add ${on} item${on === 1 ? '' : 's'} to my study</button><button class="btn" id="ticlear">Clear</button><span class="mut small">You can add more pictures first (e.g. the classes, then the midterms and the finals).</span></div>`;
}
function rowOf(t){ const r = t.closest('[data-ti]'); if (!r || !R) return null; const k = r.dataset.ti; return k[0] === 's' ? R.slots[+k.slice(1)] : R.exams[+k.slice(1)]; }
function onChange(e){
  const t = e.target;
  if (t.id === 'tiimg' || t.id === 'tifile'){ const fs = [...t.files]; t.value = ''; if (fs.length) readFiles(fs, t.id === 'tiimg'); return; }
  if (t.id === 'tifirst'){ const nf = +t.value; for (const s of R.slots) if (s.cal && !s.touched) s.day = (nf + ((+s.day - firstDay + 7) % 7)) % 7; firstDay = nf; render(); return; }
  if (t.dataset.tiname != null){ R.names[t.dataset.tiname] = t.value.trim(); return; }
  const x = rowOf(t); if (!x) return;
  if (t.hasAttribute('data-ton')){ x.on = t.checked; x.touched = true; render(); return; }
  if (t.dataset.f){ const f = t.dataset.f; x[f] = f === 'day' ? +t.value : t.value.trim(); x.touched = true; if (f === 'code') render(); }
}
async function readFiles(files, images){
  if (busy) return; busy = true;
  try {
    for (const f of files){
      if (images || /^image\//.test(f.type)){ stat(`Reading ${f.name}…`); const r = await readImage(f, stat); merge(r); }
      else if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)){ for (const r of await readPdf(f, stat)) merge(r); }
      else { const txt = await f.text(); merge(T.parseAny(txt, {today: today(), known: knownCodes()})); }
    }
    const n = R ? R.slots.length + R.exams.length : 0;
    stat(n ? `Found ${R.slots.length} class${R.slots.length === 1 ? '' : 'es'} and ${R.exams.length} exam${R.exams.length === 1 ? '' : 's'}. Check them, then add.` : 'Nothing found.');
  } catch (err){ stat('Could not read it: ' + (err && err.message || err)); if (!R) R = {slots: [], exams: [], names: {}}; render(); }
  busy = false;
}
function onClick(e){
  if (e.target === ovl || e.target.closest('[data-ticlose]')){ close(); return; }
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'tiread'){ const t = ovl.querySelector('#tipaste').value; if (!t.trim()){ ovl.querySelector('#tipaste').focus(); return; } const r = T.parseAny(t, {today: today(), known: knownCodes()}); merge(r); stat(`Found ${r.slots.length} class${r.slots.length === 1 ? '' : 'es'} and ${r.exams.length} exam${r.exams.length === 1 ? '' : 's'}.`); return; }
  if (b.id === 'tiedit'){ const ta = ovl.querySelector('#tipaste'); ta.value = R.raw; R = null; render(); ta.focus(); stat('Fix the text, then press “Read the text”.'); return; }
  if (b.id === 'ticlear'){ R = null; render(); stat(''); return; }
  if (b.id === 'tiadd'){ const n = apply(); close(); EC.toast(n); return; }
}

/* ---------- write into the study data ---------- */
function apply(){
  const out = {c: 0, s: 0, e: 0};
  const run = () => {
    const courses = db.all('courses');
    const byKey = new Map(courses.map(c => [key(c.code), c]));
    const courseFor = code => {
      const k = key(code); let c = byKey.get(k);
      if (!c){
        c = db.put('courses', {code: code.trim(), name: (R.names[code] || '').slice(0, 80), color: COLORS[byKey.size % COLORS.length], kind: 'uni', cwWeight: 35, target: 'A', grade: '', order: byKey.size});
        byKey.set(k, c); out.c++;
      } else if (!c.name && R.names[code]){ c = db.put('courses', Object.assign({}, c, {name: R.names[code]})); byKey.set(k, c); }
      return c;
    };
    const slots = db.all('slots');
    for (const s of R.slots){
      if (!s.on || !s.code || !s.from || !s.to) continue;
      const c = courseFor(s.code);
      if (slots.some(x => x.course === c.id && +x.day === +s.day && x.from === s.from)) continue;
      const doc = db.put('slots', {course: c.id, day: +s.day, from: s.from, to: s.to, type: s.type || 'Lecture', room: (s.room || '').slice(0, 40), group: s.group || ''});
      slots.push(doc); out.s++;
    }
    for (const e of R.exams){
      if (!e.on || !e.code || !e.date) continue;
      const c = courseFor(e.code), kind = e.kind === 'final' ? 'final' : 'mid', id = `${c.id}__${kind}`;
      const cur = db.get('exams', id) || {id, course: c.id, kind, title: EXDEF[kind].title, date: '', time: '', max: EXDEF[kind].max, weight: EXDEF[kind].weight, score: '', todo: []};
      db.put('exams', Object.assign({}, cur, {date: e.date, time: e.from || cur.time || '', end: e.to || '', room: (e.room || '').slice(0, 40)}));
      out.e++;
    }
  };
  if (EC.study && EC.study.act) EC.study.act(run, ''); else run();
  const parts = [out.c && `${out.c} course${out.c === 1 ? '' : 's'}`, out.s && `${out.s} class${out.s === 1 ? '' : 'es'}`, out.e && `${out.e} exam${out.e === 1 ? '' : 's'}`].filter(Boolean);
  R = null;
  return parts.length ? 'Added ' + parts.join(', ') : 'Nothing new to add';
}

EC.studyImport = {open, close, merge, apply, readImage, readPdf, _prep: prep, get state(){ return R; }, set firstDay(v){ firstDay = +v || 0; }};
})();
