/* Timetable import: turns a lecture timetable, an exam timetable or a calendar screenshot into
   classes (day + time) and exams (date + time) for the study system.
   Inputs: text (pasted from the university portal, OCR of a photo, CSV), an .ics calendar file,
   or the coloured event blocks of a calendar screenshot (Google Calendar week view and similar).
   No DOM here: the browser side (study.js) does the OCR and passes the text in. */
(function(root, factory){
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (root.EC = root.EC || {}).ttimport = m;
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';

const DAY_RX = [
  /\b(?:sun|sunday|su)\b|الأحد|الاحد|احد/i, /\b(?:mon|monday|mo)\b|الاثنين|الإثنين|اثنين/i, /\b(?:tue|tues|tuesday|tu)\b|الثلاثاء|ثلاثاء/i,
  /\b(?:wed|weds|wednesday|we)\b|الأربعاء|الاربعاء|اربعاء/i, /\b(?:thu|thur|thurs|thursday|th)\b|الخميس|خميس/i, /\b(?:fri|friday|fr)\b|الجمعة|جمعة/i,
  /\b(?:sat|saturday|sa)\b|السبت|سبت/i];
// full or 3-letter names, also with one OCR slip ("Wednesdav", "Thursdav")
const DAY_WORD = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]{0,6}\b|الأحد|الاحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة|السبت/i;
const AR_DAY = {'الأحد': 0, 'الاحد': 0, 'الاثنين': 1, 'الإثنين': 1, 'الثلاثاء': 2, 'الأربعاء': 3, 'الاربعاء': 3, 'الخميس': 4, 'الجمعة': 5, 'السبت': 6};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON_RX = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const TYPES = [[/work[\s_-]?shop/i, 'Workshop'], [/\blab(?:oratory)?s?\b|معمل/i, 'Lab'], [/\btut(?:orial)?s?\b/i, 'Tutorial'], [/\bsection\b|سكشن/i, 'Section'],
  [/\bseminar\b/i, 'Seminar'], [/\blec(?:ture)?s?\b|محاضرة/i, 'Lecture']];
const EXAM_WORD = /\b(exam|midterm|mid-term|final|quiz|test)\b|امتحان|اختبار|ميدترم|فاينل/i;
const pad = n => String(n).padStart(2, '0');
const hm = (h, m) => `${pad(h)}:${pad(m)}`;
const mins = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };

/* ---------- course codes ---------- */
// "ENG_201", "ENG 201", "CS102x", "DSN202L", and OCR slips: "csi21" → CS121, "MTHI06" → MTH106, "Cs215"
const CODE_RX = /(?<![A-Za-z0-9_])([A-Za-z]{2,4})[ ]?(_?)[ ]?([0-9OoIil|]{3})([A-Za-z])?(?![A-Za-z0-9])/g;
function codesIn(line){
  const out = []; let m; CODE_RX.lastIndex = 0;
  while ((m = CODE_RX.exec(line))){
    let letters = m[1], digits = m[3];
    if ((digits.match(/[0-9]/g) || []).length < 2) continue;
    digits = digits.replace(/[Oo]/g, '0').replace(/[Iil|]/g, '1');
    const L = letters.toUpperCase();
    if (/^(FROM|TO|AND|THE|ROOM|DAY|NAME|ID|PM|AM|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|SUN|MON|TUE|WED|THU|FRI|SAT|FALL|SPRING|SUMMER|WINTER|GMT|UTC|LEVEL|YEAR|GROUP|SEC)$/.test(L)) continue;
    const suffix = m[4] || '';
    out.push({code: L + (m[2] ? '_' : '') + digits + suffix, i: m.index, len: m[0].length});
  }
  // OCR: "csi21" / "cs1 21" — letters ending in i/l followed by two digits
  const rx2 = /(?<![A-Za-z0-9_])([A-Za-z]{2,3})[iIl|]\s?([0-9]{2})([A-Za-z])?(?![A-Za-z0-9])/g;
  while ((m = rx2.exec(line))){
    if (out.some(o => m.index < o.i + o.len && o.i < m.index + m[0].length)) continue;
    out.push({code: m[1].toUpperCase() + '1' + m[2] + (m[3] || ''), i: m.index, len: m[0].length, ocr: true});
  }
  return out.sort((a, b) => a.i - b.i);
}
// letters and digits OCR mixes up, for matching a code with ones already known
const canon = c => String(c).toUpperCase().replace(/[\s_-]/g, '').replace(/[$S]/g, '5').replace(/O/g, '0').replace(/[IL|]/g, '1').replace(/B/g, '8').replace(/Z/g, '2');
function lev(a, b){
  if (a === b) return 0; if (Math.abs(a.length - b.length) > 1) return 9;
  const d = Array.from({length: a.length + 1}, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// pick the known spelling of a code ("Cs215" → "CS215", "C8121" → "CS121", "CSI121" → "CS121") when the two differ only by
// characters OCR mixes up; "AR200" and "TR200" are different courses and stay apart
const conf = c => String(c).toUpperCase().replace(/[\s_-]/g, '').replace(/[$58B]/g, 'S').replace(/[0DQ]/g, 'O').replace(/[1IL|!]/g, 'I').replace(/2/g, 'Z').replace(/6/g, 'G');
function snapCode(code, known){
  if (!known || !known.length) return code;
  const k = conf(code);
  for (const c of known) if (codeKey(c) === codeKey(code)) return c;
  for (const c of known) if (conf(c) === k) return c;
  for (const c of known){
    const a = conf(c);
    if (k.length === a.length + 1) for (let i = 0; i < k.length; i++) if (k[i] === 'I' && k.slice(0, i) + k.slice(i + 1) === a) return c;   // a stray I/1
  }
  return code;
}
const codeKey = c => String(c).toUpperCase().replace(/[\s_-]/g, '');

/* ---------- times, days, dates ---------- */
// every clock time in a line, in order: "08:00", "8.30", "3:30 pm", "11am"
function timesIn(line){
  const out = [], rx = /(?<![0-9:])(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?|ص|م)?(?![0-9])/gi; let m;
  while ((m = rx.exec(line))){
    const h = +m[1], mi = m[2] == null ? null : +m[2], ap = m[3] ? m[3].toLowerCase()[0] : '';
    if (mi == null && !ap) continue;                      // a bare number is not a time
    if (h > 24 || (mi != null && mi > 59)) continue;
    const before = line.slice(Math.max(0, m.index - 1), m.index);
    if (/[A-Za-z]/.test(before)) continue;                // "K102" etc.
    out.push({h, m: mi || 0, ap: ap === 'ص' ? 'a' : ap === 'م' ? 'p' : ap, i: m.index, len: m[0].length});
  }
  return out;
}
function to24(t, ap){ let h = t.h; const a = t.ap || ap; if (a === 'p' && h < 12) h += 12; if (a === 'a' && h === 12) h = 0; return h * 60 + t.m; }
// "8 – 9:30am", "11am – 12:30pm", "12:30 – 2pm", "2 – 3:30pm", "08:00 to 09:30", "08:45 \ 11:45"
function rangeIn(line){
  const r = /(?<![0-9:])(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\s*(?:[-–—~]|to|till|until|\\|\/|إلى|الى|حتى)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?![0-9])/i.exec(line);
  if (r && (r[2] != null || r[3] || r[5] != null || r[6])){
    const a = {h: +r[1], m: +(r[2] || 0), ap: r[3] ? r[3][0].toLowerCase() : ''}, b = {h: +r[4], m: +(r[5] || 0), ap: r[6] ? r[6][0].toLowerCase() : ''};
    if (a.h <= 24 && b.h <= 24 && a.m < 60 && b.m < 60){
      let to = to24(b), from;
      if (a.ap) from = to24(a);
      else if (b.ap){ from = to24(a, b.ap); if (from > to) from = to24(a, 'a'); }
      else { from = to24(a); if (to < from && to + 720 > from) to += 720; }
      if (!b.ap && !a.ap && from < 7 * 60 && from + 720 < 22 * 60 && to < 12 * 60){ from += 720; to += 720; }   // "2:00–3:30" in a class table is the afternoon
      if (to > from && to - from <= 8 * 60) return {from: hm(Math.floor(from / 60), from % 60), to: hm(Math.floor(to / 60), to % 60), i: r.index, len: r[0].length};
    }
  }
  const ts = timesIn(line);
  if (ts.length >= 2){
    let from = to24(ts[0], ts[1].ap), to = to24(ts[1]);
    if (from > to && !ts[0].ap) from = to24(ts[0], 'a');
    if (to > from && to - from <= 8 * 60) return {from: hm(Math.floor(from / 60), from % 60), to: hm(Math.floor(to / 60), to % 60), i: ts[0].i, len: ts[1].i + ts[1].len - ts[0].i};
  }
  if (ts.length === 1){ const f = to24(ts[0]); return {from: hm(Math.floor(f / 60), f % 60), to: '', i: ts[0].i, len: ts[0].len}; }
  return null;
}
function dayIn(line){
  const m = DAY_WORD.exec(line); if (!m) return null;
  if (AR_DAY[m[0]] != null) return {day: AR_DAY[m[0]], i: m.index, len: m[0].length};
  const k = m[1].toLowerCase(), word = m[0].toLowerCase();
  const full = {sun: 'sunday', mon: 'monday', tue: 'tuesday', wed: 'wednesday', thu: 'thursday', fri: 'friday', sat: 'saturday'}[k];
  // "Monday", "Mon", "Mondav"; not "month", "sat" inside other words is already cut by \b
  if (word.length > 3 && lev(word, full) > 2 && !/^(tues|thur|thurs|weds)$/.test(word)) return null;
  return {day: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(k), i: m.index, len: m[0].length};
}
// "Monday, 28 Dec, 2026", "Dec 28, 2026", "28/12/2026", "2026-12-28", "28-12-26", "28 Dec" (year guessed from today)
function dateIn(line, todayStr){
  let m, y, mo, d, i, len;
  const ref = todayStr ? todayStr.split('-').map(Number) : (() => { const t = new Date(); return [t.getFullYear(), t.getMonth() + 1, t.getDate()]; })();
  if ((m = /(?<![0-9])(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?![0-9])/.exec(line))){ y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = new RegExp('(?<![0-9])(\\d{1,2})(?:st|nd|rd|th)?[\\s,.-]*' + MON_RX + '\\.?[\\s,.-]*(\\d{4}|\\d{2}(?![0-9:]))?', 'i').exec(line))){ d = +m[1]; mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1; y = m[3] ? +m[3] : null; }
  else if ((m = new RegExp(MON_RX + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![0-9:])[\\s,]*(\\d{4})?', 'i').exec(line))){ mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1; d = +m[2]; y = m[3] ? +m[3] : null; }
  else if ((m = /(?<![0-9:])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![0-9])/.exec(line))){ d = +m[1]; mo = +m[2]; y = +m[3]; if (mo > 12 && d <= 12){ const t = d; d = mo; mo = t; } }
  else return null;
  i = m.index; len = m[0].length;
  if (y != null && y < 100) y += 2000;
  if (y == null){ y = ref[0]; if (mo < ref[1] - 2) y++; }   // "28 Dec" seen in October → this year; "5 Jan" seen in December → next year
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  return {date: `${y}-${pad(mo)}-${pad(d)}`, i, len};
}
// the first type word in the line ("Section, Lab 3" is a section in lab 3)
function typeIn(line){ let best = null; for (const [rx, t] of TYPES){ const m = rx.exec(line); if (m && (!best || m.index < best.i)) best = {type: t, i: m.index, len: m[0].length}; } return best; }
// a room is one capital letter + 3 digits ("K102", "B145"), optionally "G-202", "Hall 3"
function roomIn(line){
  // OCR reads 0 as O inside a room too ("KOO1")
  let m = /(?<![A-Za-z0-9_])([A-Z])[ -]?((?=[0-9O]*[0-9])[0-9O]{3})(?=[0OoA-Z]?\b|[^0-9])/.exec(line);
  if (m) return {room: m[1] + m[2].replace(/O/g, '0'), i: m.index, len: m[0].length};
  m = /\b(?:room|hall|lab|قاعة|مدرج)\s*[:#]?\s*([A-Za-z]?\d{1,4}[A-Za-z]?)\b/i.exec(line);
  return m ? {room: m[0].replace(/\s*[:#]\s*/, ' ').trim(), i: m.index, len: m[0].length} : null;
}
function groupAfter(s){
  const m = /^[\s|(\[]*([A-Za-z0-9]{1,2})[)\]]?(?=\s|$|\|)/.exec(s); if (!m) return '';
  let g = m[1];
  if (/^[0oO]$/.test(g)) return 'O';
  g = g.replace(/^8(?=\d$)/, 'B');
  g = g.replace(/^([A-Za-z])[tlI|i]$/, '$11').toUpperCase();
  return /^[A-Z][0-9]?$/.test(g) ? g : '';
}
function cleanName(s){
  return String(s).replace(/^[\s‘’'"`|:;,.\-–—]+|[\s‘’'"`|:;,.\-–—\\]+$/g, '')
    .replace(/\s+(?:Il|lI|li|Ii|ll)\b/g, ' II').replace(/\s+(?:Ill|lll|IIl)\b/g, ' III').replace(/\s+l\b/g, ' I')
    .replace(/\s{2,}/g, ' ').slice(0, 80);
}

/* ---------- text: lecture table and exam table ---------- */
// opts: {today:'YYYY-MM-DD', known:[codes the user already has]}
function parseText(text, opts){
  opts = opts || {};
  const res = {slots: [], exams: [], names: {}, notes: []};
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(l => l.replace(/[\t|]+/g, '  ').replace(/[  ]+/g, ' ').trim()).filter(Boolean);
  let carryDay = null, carryDate = null;
  for (let li = 0; li < lines.length; li++){
    let line = lines[li];
    if (/^(id|name|faculty|major|semester|student)\s*[:：]/i.test(line) || /\bname\s*:/i.test(line) && /\bid\s*:/i.test(line)) continue;   // the student header line
    const date = dateIn(line, opts.today), codes = codesIn(line);
    let day = dayIn(line);
    const range = rangeIn(line.replace(date ? line.substr(date.i, date.len) : '\u0000', ' '));
    if (!codes.length && !range){
      // a day or date on a line of its own (merged cell) applies to the next rows
      if (day && line.length < 20) carryDay = day.day;
      if (date && line.length < 30) carryDate = date.date;
      continue;
    }
    let code = codes.length ? codes[0].code : '';
    let rest = line;
    for (const c of codes.slice(0, 1)) rest = rest.slice(0, c.i) + ' '.repeat(c.len) + rest.slice(c.i + c.len);
    if (date) rest = rest.slice(0, date.i) + ' '.repeat(date.len) + rest.slice(date.i + date.len);
    if (day && !date) rest = rest.slice(0, day.i) + ' '.repeat(day.len) + rest.slice(day.i + day.len);
    // the course name: the words after the code up to the first time (exam table), or around it
    let name = '';
    if (codes.length){
      const after = line.slice(codes[0].i + codes[0].len);
      const stop = after.search(/(?<![0-9:])\d{1,2}[:.]\d{2}|\bfrom\b|\bLecture\b|\bLab\b|\bTutorial\b|\bSection\b|\bWork[_ ]?shop\b/i);
      name = cleanName(stop >= 0 ? after.slice(0, stop) : after);
      if (/^[A-Z]\s?\d{3}\b/.test(name) || name.length < 3 || /^[A-Za-z0-9]{1,2}$/.test(name)) name = '';
      if (name) res.names[code] = res.names[code] || name;
    }
    const type = typeIn(rest), room = roomIn(rest.replace(/(?<![0-9:])\d{1,2}[:.]\d{2}/g, m => ' '.repeat(m.length)));
    let group = '';
    if (type) group = groupAfter(rest.slice(type.i + type.len));
    if (!code){
      // no code: use the remaining words as the course ("Calculus II  Monday  09:00  10:30")
      let left = rest.replace(/(?<![0-9:])\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?/gi, ' ').replace(/\b(from|to|till|until)\b/gi, ' ');
      if (type) left = left.replace(TYPES.find(t => t[1] === type.type)[0], ' ');
      if (room) left = left.replace(room.room, ' ');
      left = cleanName(left.replace(/[,;\\/]+/g, ' ').replace(EXAM_WORD, ' '));
      if (left.length < 2 || !/[A-Za-z؀-ۿ]{2}/.test(left)) continue;
      code = left.slice(0, 40); name = '';
    }
    const isExam = !!date || (carryDate && !day && EXAM_WORD.test(line));
    if (isExam){
      const d = date ? date.date : carryDate;
      if (date) carryDate = date.date;
      const e = {code, name, date: d, from: range ? range.from : '', to: range ? range.to : '', room: room ? room.room : ''};
      if (/\bmid|ميد/i.test(line)) e.kind = 'mid'; else if (/\bfinal|فاينل|نهائي/i.test(line)) e.kind = 'final';
      res.exams.push(e);
      continue;
    }
    if (day) carryDay = day.day; else if (carryDay != null) day = {day: carryDay}; else continue;
    if (!range || !range.to) continue;
    res.slots.push({code, day: day.day, from: range.from, to: range.to, type: type ? type.type : 'Lecture', room: room ? room.room : '', group});
  }
  return finish(res, opts);
}
// fix OCR slips in codes against the user's courses and the codes seen more often, then de-duplicate
function finish(res, opts){
  const seen = {};
  for (const x of res.slots.concat(res.exams)) seen[x.code] = (seen[x.code] || 0) + 1;
  let real = Object.keys(seen).filter(c => /^[A-Z]{2,4}_?\d{3}[A-Za-z]?$/.test(c));
  // "CSI121" is "CS121" read with a stray I (the 1 doubled): fold it into its twin first
  const alias = {};
  for (const c of real){ const st = /^([A-Z]{2,3})[IL](\d{3}[A-Za-z]?)$/.exec(c), tw = st && real.concat(opts.known || []).find(x => codeKey(x) === st[1] + st[2]); if (tw){ alias[c] = tw; seen[tw] = (seen[tw] || 0) + seen[c]; } }
  real = real.filter(c => !alias[c]);
  // the spelling seen most (and ones the user already has) win
  const known = (opts.known || []).concat(real.sort((a, b) => seen[b] - seen[a] || (/[a-z]$/.test(b) ? 1 : 0) - (/[a-z]$/.test(a) ? 1 : 0)));
  const fix = c => {
    if (!/\d{3}/.test(c)) return c;
    if (alias[c]) c = alias[c];
    const own = (opts.known || []).find(k => codeKey(k) === codeKey(c)); if (own) return own;
    for (const k of known){ if (k === c) break; const s = snapCode(c, [k]); if (s !== c && ((opts.known || []).includes(k) || (seen[k] || 0) > (seen[c] || 0))) return s; }
    // "CS102X" and "CS102x" are the same course: keep the spelling seen most
    const same = real.filter(k => codeKey(k) === codeKey(c)).sort((a, b) => seen[b] - seen[a]);
    return same[0] || c;
  };
  const names = {};
  for (const [c, n] of Object.entries(res.names)){ const f = fix(c); if (!names[f] || n.length > names[f].length) names[f] = n; }
  const slots = [], sk = new Set();
  for (const s of res.slots){ s.code = fix(s.code); const k = `${codeKey(s.code)}|${s.day}|${s.from}`; if (sk.has(k)) continue; sk.add(k); slots.push(s); }
  const exams = [], ek = new Set();
  for (const e of res.exams){
    e.code = fix(e.code); if (!e.name && names[e.code]) e.name = names[e.code];
    const k = `${codeKey(e.code)}|${e.date}`; if (ek.has(k)) continue; ek.add(k);
    if (!e.kind) e.kind = guessKind(e);
    exams.push(e);
  }
  for (const e of exams) if (e.name) names[e.code] = names[e.code] || e.name;
  return {slots, exams, names, notes: res.notes};
}
// a midterm is short (about 1.5 h); a final is 2.5 h or more
function guessKind(e){
  if (e.from && e.to){ const d = mins(e.to) - mins(e.from); if (d > 0) return d >= 150 ? 'final' : 'mid'; }
  return 'mid';
}

/* ---------- OCR words → table rows ---------- */
// The OCR may read a table column by column. Rebuilding the rows from where each word sits keeps
// "Monday, 9 Nov, 2026  LN203  Second Language Aquisition  13:00 \ N307 O  14:30" on one line.
// words: [{text, bbox:{x0,y0,x1,y1}}]
function linesFromWords(words){
  const ws = (words || []).filter(w => w && w.text && w.text.trim() && w.bbox).map(w => ({t: w.text.trim(), x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1, cy: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0}));
  if (!ws.length) return '';
  const hs = ws.map(w => w.h).sort((a, b) => a - b), mh = hs[Math.floor(hs.length / 2)] || 10;
  ws.sort((a, b) => a.cy - b.cy);
  const rows = [];
  for (const w of ws){
    // the row whose middle is closest, if it is within half a letter height
    let best = null, bd = 1e9;
    for (let i = rows.length - 1; i >= 0 && i >= rows.length - 4; i--){ const d = Math.abs(rows[i].cy - w.cy); if (d < bd){ bd = d; best = rows[i]; } }
    if (best && bd <= Math.max(mh * 0.55, 3)){ best.w.push(w); best.cy = best.w.reduce((s, x) => s + x.cy, 0) / best.w.length; }
    else rows.push({cy: w.cy, w: [w]});
  }
  return rows.map(r => { r.w.sort((a, b) => a.x0 - b.x0); let out = '', last = null; for (const w of r.w){ if (last) out += (w.x0 - last.x1 > mh * 1.6 ? '\t' : ' '); out += w.t; last = w; } return out; }).join('\n');
}

/* ---------- calendar screenshot: coloured event blocks ---------- */
// img: {width, height, data: RGBA}. Returns the boxes of the coloured blocks (events), not the grid.
function findBlocks(img, opt){
  opt = opt || {};
  const W = img.width, H = img.height, D = img.data, N = W * H;
  const mask = new Uint8Array(N);
  for (let p = 0, q = 0; p < N; p++, q += 4){
    const r = D[q], g = D[q + 1], b = D[q + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx > 70 && (mx - mn) > 0.22 * mx && (mx - mn) > 28) mask[p] = 1;
  }
  // close the text holes inside a block: fill each row's short gaps between coloured runs
  const gap = Math.max(4, Math.round(W / 120));
  for (let y = 0; y < H; y++){
    let last = -1;
    for (let x = 0; x < W; x++){ const p = y * W + x; if (mask[p] === 1){ if (last >= 0 && x - last > 1 && x - last <= gap) for (let k = last + 1; k < x; k++) mask[y * W + k] = 2; last = x; } }
  }
  const lab = new Int32Array(N), boxes = [], stack = new Int32Array(N);
  let id = 0;
  for (let s = 0; s < N; s++){
    if (!mask[s] || lab[s]) continue;
    id++; let sp = 0; stack[sp++] = s; lab[s] = id;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, n = 0, cr = 0, cg = 0, cb = 0;
    while (sp){
      const p = stack[--sp], x = p % W, y = (p - x) / W; n++;
      if (mask[p] === 1){ cr += D[p * 4]; cg += D[p * 4 + 1]; cb += D[p * 4 + 2]; }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && mask[p - 1] && !lab[p - 1]){ lab[p - 1] = id; stack[sp++] = p - 1; }
      if (x < W - 1 && mask[p + 1] && !lab[p + 1]){ lab[p + 1] = id; stack[sp++] = p + 1; }
      if (y > 0 && mask[p - W] && !lab[p - W]){ lab[p - W] = id; stack[sp++] = p - W; }
      if (y < H - 1 && mask[p + W] && !lab[p + W]){ lab[p + W] = id; stack[sp++] = p + W; }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w < Math.max(24, W * 0.035) || h < Math.max(14, H * 0.025)) continue;     // the red "now" line, dots, icons
    if (n / (w * h) < 0.55) continue;                                                // not a filled box
    if (w > W * 0.6) continue;                                                       // a banner or a header bar
    boxes.push({x0, y0, x1, y1, w, h, color: `rgb(${Math.round(cr / n)},${Math.round(cg / n)},${Math.round(cb / n)})`});
  }
  return boxes;
}
// which day column each block is in. Columns are the same width; the first one is opt.firstDay (0 = Sunday).
function columnsOf(blocks, width, opt){
  opt = opt || {};
  const n = opt.cols || 7, first = opt.firstDay == null ? 0 : opt.firstDay;
  if (!blocks.length) return [];
  const xs = blocks.map(b => b.x0).sort((a, b) => a - b);
  const minW = Math.min.apply(null, blocks.map(b => b.w));
  // centres of the distinct x positions
  const cl = []; for (const x of xs){ const c = cl[cl.length - 1]; if (c && x - c.max < minW * 0.5){ c.max = x; c.sum += x; c.n++; } else cl.push({min: x, max: x, sum: x, n: 1}); }
  const cs = cl.map(c => c.sum / c.n);
  const medW = blocks.map(b => b.w).sort((a, b) => a - b)[Math.floor(blocks.length / 2)];
  let pitch = medW * 1.08;
  const diffs = []; for (let i = 1; i < cs.length; i++) diffs.push(cs[i] - cs[i - 1]);
  const big = diffs.filter(d => d > medW * 0.8);
  if (big.length){
    let p = Math.min.apply(null, big);
    for (let it = 0; it < 3; it++){ let s = 0, k = 0; for (const d of big){ const r = Math.max(1, Math.round(d / p)); s += d; k += r; } p = s / k; }
    pitch = p;
  }
  const left = cs[0];
  // how many columns fit to the right of the first block tells which column it is (the week ends at the right edge)
  const span = Math.round((width - left) / pitch);
  const off = opt.firstCol != null ? opt.firstCol : Math.max(0, Math.min(n - 1, n - span));
  return blocks.map(b => { const k = Math.max(0, Math.min(n - 1, off + Math.floor((b.x0 - left + pitch * 0.3) / pitch))); return (first + k) % 7; });
}
// the text of one block: "CS215 – Lab (A1) | K003  9:30 – 11am  K003 O"
function parseBlock(text){
  // OCR: "3:30 – Spm" (5), "1am – 12:30pm" is fixed later from the block's place on the grid
  const t = String(text || '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').replace(/(?<![A-Za-z])S(?=\s?[ap]m\b)/g, '5').replace(/(?<![A-Za-z])[Il](?=\d?:\d{2}|\s?[ap]m\b)/g, '1').trim();
  const codes = codesIn(t);
  const r = rangeIn(t), ty = typeIn(t);
  let rest = t; if (codes[0]) rest = rest.slice(0, codes[0].i) + ' '.repeat(codes[0].len) + rest.slice(codes[0].i + codes[0].len);
  const room = roomIn(rest.replace(/(?<![0-9:A-Za-z])\d{1,2}([:.]\d{2})?\s*(am|pm)?(?![0-9])/gi, m => ' '.repeat(m.length)));
  const g = /\(([A-Za-z0-9]{1,2})\)/.exec(t);
  let code = codes[0] ? codes[0].code : '';
  if (!code){ const w = t.split(/\s[-–—|]\s|\s\|/)[0].trim(); if (/[A-Za-z]{3}/.test(w) && w.length <= 40) code = w; }
  return {code, type: ty ? ty.type : 'Lecture', from: r ? r.from : '', to: r ? r.to : '', room: room ? room.room : '', group: g ? groupAfter(g[1]) : '', text: t};
}
// blocks: [{x0,y0,x1,y1,w,h,text}] → class slots; a block whose time could not be read gets one from its height on the grid
function fromBlocks(blocks, width, opt){
  opt = opt || {};
  const parsed = blocks.map(b => Object.assign({}, b, parseBlock(b.text)));
  const days = columnsOf(parsed, width, opt);
  // y → minutes, fitted on the blocks whose times were read; points far off the line (an OCR slip) are dropped and the line fitted again
  let pts = []; for (const p of parsed) if (p.from && p.to){ pts.push([p.y0, mins(p.from)], [p.y1, mins(p.to)]); }
  let a = null, b = null;
  const fit = () => { const n = pts.length, sx = pts.reduce((s, p) => s + p[0], 0), sy = pts.reduce((s, p) => s + p[1], 0), sxx = pts.reduce((s, p) => s + p[0] * p[0], 0), sxy = pts.reduce((s, p) => s + p[0] * p[1], 0); if (n < 4 || n * sxx === sx * sx) return false; a = (n * sxy - sx * sy) / (n * sxx - sx * sx); b = (sy - a * sx) / n; return a > 0; };
  if (fit()){ pts = pts.filter(p => Math.abs(a * p[0] + b - p[1]) < 40); if (!fit()) a = null; } else a = null;
  const r15 = m => { m = Math.round(m / 15) * 15; return hm(Math.floor(m / 60), m % 60); };
  const res = {slots: [], exams: [], names: {}, notes: []};
  parsed.forEach((p, i) => {
    if (!p.code || (!codesIn(p.text).length && !(p.from && p.to))) return;     // "Vitamin D": a reminder, not a class
    let from = p.from, to = p.to;
    if (a){
      const f = r15(a * p.y0 + b), z = r15(a * p.y1 + b);
      if (!from || Math.abs(mins(from) - mins(f)) > 40) from = f;
      if (!to || Math.abs(mins(to) - mins(z)) > 40) to = z;
    }
    if (!from || !to || mins(to) <= mins(from)) return;
    if (EXAM_WORD.test(p.text) && opt.today){ /* a dated exam needs the week's dates: leave it to the user as a class */ }
    res.slots.push({code: p.code, day: days[i], from, to, type: p.type, room: p.room, group: p.group, color: p.color});
  });
  return finish(res, opt);
}

/* ---------- .ics (Google Calendar, Outlook export) ---------- */
function parseIcs(text, opts){
  opts = opts || {};
  const src = String(text || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const res = {slots: [], exams: [], names: {}, notes: []};
  const evs = src.split(/BEGIN:VEVENT/).slice(1).map(b => b.split(/END:VEVENT/)[0]);
  const val = (b, k) => { const m = new RegExp('^' + k + '(?:;[^:\\n]*)?:(.*)$', 'mi').exec(b); return m ? m[1].trim().replace(/\\n/g, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\') : ''; };
  const dt = s => { const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(s); if (!m) return null; let d = m[4] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])) : null; if (d && !m[7]) d = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]); return {date: `${m[1]}-${m[2]}-${m[3]}`, d, allDay: !m[4]}; };
  const local = d => ({date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: hm(d.getHours(), d.getMinutes()), day: d.getDay()});
  const count = {};
  const items = [];
  for (const b of evs){
    const sum = val(b, 'SUMMARY'), loc = val(b, 'LOCATION'), s = dt(val(b, 'DTSTART')), e = dt(val(b, 'DTEND')), rr = val(b, 'RRULE');
    if (!s || s.allDay || !sum) continue;
    const a = local(s.d), z = e && e.d ? local(e.d) : null;
    const codes = codesIn(sum), ty = typeIn(sum);
    const code = codes[0] ? codes[0].code : cleanName(sum.replace(EXAM_WORD, ' ').split(/\s[-–—|]\s/)[0]).slice(0, 40);
    const rm = roomIn(loc + ' ' + sum);
    const it = {code, sum, a, z, room: rm ? rm.room : cleanName(loc).slice(0, 30), type: ty ? ty.type : 'Lecture', weekly: /FREQ=WEEKLY/i.test(rr), exam: EXAM_WORD.test(sum)};
    if (codes[0]){ const after = cleanName(sum.slice(codes[0].i + codes[0].len).replace(/\b(lecture|lab|tutorial|section|workshop|exam|midterm|final)\b.*$/i, '')); if (after.length > 3) res.names[code] = after; }
    const k = `${codeKey(code)}|${a.day}|${a.time}`; count[k] = (count[k] || 0) + 1; it.k = k;
    items.push(it);
  }
  for (const it of items){
    if (it.exam && !it.weekly){
      const e = {code: it.code, name: '', date: it.a.date, from: it.a.time, to: it.z ? it.z.time : '', room: it.room};
      if (/\bmid|ميد/i.test(it.sum)) e.kind = 'mid'; else if (/\bfinal|فاينل/i.test(it.sum)) e.kind = 'final';
      res.exams.push(e);
    } else if (it.weekly || count[it.k] >= 2 || !opts.onlyWeekly) {
      if (!it.weekly && count[it.k] < 2 && !codesIn(it.sum).length) continue;      // a one-off appointment, not a class
      res.slots.push({code: it.code, day: it.a.day, from: it.a.time, to: it.z ? it.z.time : '', type: it.type, room: it.room, group: ''});
    }
  }
  res.slots = res.slots.filter(s => s.to);
  return finish(res, opts);
}

// the right reader for a file or a paste
function parseAny(text, opts){
  if (/BEGIN:VCALENDAR|BEGIN:VEVENT/.test(text)) return parseIcs(text, opts);
  if (/<\s*(table|tr|td)\b/i.test(text)){
    // an HTML page saved from the portal: one line per row, cells apart
    text = text.replace(/<\s*(script|style)[\s\S]*?<\/\s*\1\s*>/gi, ' ').replace(/<\s*\/\s*tr\s*>/gi, '\n').replace(/<\s*br\s*\/?>/gi, ' ').replace(/<\s*\/\s*t[dh]\s*>/gi, '\t').replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n));
  }
  // CSV / TSV: cells to spaces (dates with commas still read fine)
  text = text.split('\n').map(l => /^[^,]*(,[^,]*){3,}$/.test(l) && !/\d{1,2}\s+\w{3},\s*\d{4}/.test(l) ? l.replace(/"/g, '').replace(/,/g, '\t') : l).join('\n');
  return parseText(text, opts);
}

return {parseText, parseIcs, linesFromWords, parseAny, parseBlock, fromBlocks, findBlocks, columnsOf, codesIn, snapCode, rangeIn, dateIn, dayIn, roomIn, timesIn, guessKind, codeKey, canon};
});
