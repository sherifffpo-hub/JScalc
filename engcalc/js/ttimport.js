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
// Arabic from PDFs comes in presentation forms (ﺟﺪول) and with tatweel (اﻻﺣــــﺪ): make it plain letters
const arPlain = t => /[\u0600-\u06FF\uFB50-\uFEFF]/.test(t) ? t.normalize('NFKC').replace(/\u0640/g, '').replace(/[أإآ]/g, 'ا').replace(/ى(?=\s|$)/g, 'ي') : t;
const AR_DAY = {'الأحد': 0, 'الاحد': 0, 'الاثنين': 1, 'الإثنين': 1, 'الثلاثاء': 2, 'الأربعاء': 3, 'الاربعاء': 3, 'الخميس': 4, 'الجمعة': 5, 'السبت': 6};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON_RX = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const TYPES = [[/work[\s_-]?shop/i, 'Workshop'], [/\blab(?:oratory)?s?\b|معمل/i, 'Lab'], [/\btut(?:orial)?s?\b/i, 'Tutorial'], [/\bsections?\b|\bsec\.(?=\s*[A-Z0-9(]|\s|$)|سكشن/i, 'Section'],
  [/\bseminar\b/i, 'Seminar'], [/\blec(?:ture)?s?\b|محاضرة/i, 'Lecture']];
const EXAM_WORD = /\b(exam|exams|examination|examinations|midterm|mid-term|final|finals|quiz|test)\b|امتحان|اختبار|ميدترم|فاينل/i;
const pad = n => String(n).padStart(2, '0');
const hm = (h, m) => `${pad(h)}:${pad(m)}`;
const mins = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };

/* ---------- course codes ---------- */
// "ENG_201", "ENG 201", "CS102x", "DSN202L", and OCR slips: "csi21" → CS121, "MTHI06" → MTH106, "Cs215"
const CODE_RX = /(?<![A-Za-z0-9_])([A-Za-z]{2,4})[ ]?([_-]?)[ ]?([0-9OoIil|]{3,4})([A-Za-z])?(?![A-Za-z0-9])/g;
function codesIn(line){
  const out = []; let m; CODE_RX.lastIndex = 0;
  const dayLike = t => /^(sun|mon|tue|wed|thu|fri|sat)[a-z]*[\s,.]/i.test(t + ' ') && /^(sun|mon|tue|wed|thu|fri|sat)/i.test(t);
  while ((m = CODE_RX.exec(line))){
    let letters = m[1], digits = m[3];
    { const pre = line.slice(Math.max(0, m.index - 24), m.index);
      // "Venue B: ENG-2002", "Team 4 - 6: ENG AC203", "Venues: ENG-2001" are rooms
      if (/\b(venues?|rooms?|location|halls?|loc|teams?|groups?|labs?)\b[^:]{0,12}[:#]\s*(?:[A-Z]{2,4}\s)?$/i.test(pre) || /\b(venues?|rooms?|location|hall|loc)\b[^A-Za-z0-9]{0,4}(?:[A-Z]\s*[:#]\s*)?$/i.test(pre)) continue; }
    if (dayLike(m[0]) && /^[A-Za-z]+\s/.test(m[0]) || /^(sun|mon|tue|wed|thu|fri|sat)/i.test(m[1] + m[3])) continue;    // "Fri 13 Nov" is a date
    if ((digits.match(/[0-9]/g) || []).length < 2) continue;
    if (digits.length === 4 && /\s/.test(m[0]) && /^(19|20)\d\d$/.test(digits)) continue;        // "Term 2025" is a year
    digits = digits.replace(/[Oo]/g, '0').replace(/[Iil|]/g, '1');
    const L = letters.toUpperCase();
    if (/^(FROM|TO|AND|THE|ROOM|DAY|NAME|ID|PM|AM|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|SUN|MON|TUE|WED|THU|FRI|SAT|FALL|SPRING|SUMMER|WINTER|GMT|UTC|LEVEL|YEAR|GROUP|SEC|SEM|TERM|AY|PAGE|REV|VER|NO|TEL|FAX|POBOX)$/.test(L)) continue;
    const suffix = m[4] || '';
    // "MTHI106": an I right before a 1 is the 1 read twice
    if (/^[A-Z]{2,3}I$/.test(L) && /^1/.test(digits)){ out.push({code: L.slice(0, -1) + (m[2] || '') + digits + suffix, i: m.index, len: m[0].length}); continue; }
    out.push({code: L + (m[2] || '') + digits + suffix, i: m.index, len: m[0].length});
  }
  // OCR: "csi21" / "cs1 21" — letters ending in i/l followed by two digits
  const rx2 = /(?<![A-Za-z0-9_])([A-Za-z]{2,3})[iIl|]\s?([0-9]{2})([A-Za-z])?(?![A-Za-z0-9])/g;
  while ((m = rx2.exec(line))){
    if (/^(sun|mon|tue|wed|thu|fri|sat)/i.test(m[0])) continue;
    if (out.some(o => m.index < o.i + o.len && o.i < m.index + m[0].length)) continue;
    out.push({code: m[1].toUpperCase() + '1' + m[2] + (m[3] || ''), i: m.index, len: m[0].length, ocr: true});
  }
  // OCR: "C5215" is "CS215" (S read as 5); one letter and four digits is no room and no code otherwise
  const rx3 = /(?<![A-Za-z0-9_])([A-Z])[5$8]([0-9]{3})([A-Za-z])?(?![A-Za-z0-9])/g;
  while ((m = rx3.exec(line))){ if (!out.some(o => m.index < o.i + o.len && o.i < m.index + m[0].length)) out.push({code: m[1] + 'S' + m[2] + (m[3] || ''), i: m.index, len: m[0].length, ocr: true}); }
  return out.sort((a, b) => a.i - b.i);
}
// letters and digits OCR mixes up, for matching a code with ones already known
const canon = c => String(c).toUpperCase().replace(/[\s_-]/g, '').replace(/[$S]/g, '5').replace(/O/g, '0').replace(/[IL|]/g, '1').replace(/B/g, '8').replace(/Z/g, '2');
function levAll(a, b){
  const d = Array.from({length: a.length + 1}, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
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
    // a letter read twice: "CSS215" → "CS215"
    const L = (String(code).toUpperCase().match(/^[A-Z]+/) || [''])[0];
    for (let i = 1; i < L.length; i++) if (L[i] === L[i - 1] && codeKey(code.slice(0, i) + code.slice(i + 1)) === codeKey(c)) return c;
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
    out.push({h, m: fixMin(mi || 0), ap: ap === 'ص' ? 'a' : ap === 'م' ? 'p' : ap, i: m.index, len: m[0].length});
  }
  return out;
}
// OCR reads the last 0 of ":00" / ":30" as 6, 8 or 9 ("11:06"); classes and exams start on the quarter hour
const fixMin = m => (m % 10 >= 6 && [0, 3].includes(Math.floor(m / 10))) ? Math.floor(m / 10) * 10 : m;
function to24(t, ap){ let h = t.h; const a = t.ap || ap; if (a === 'p' && h < 12) h += 12; if (a === 'a' && h === 12) h = 0; return h * 60 + t.m; }
// "8 – 9:30am", "11am – 12:30pm", "12:30 – 2pm", "2 – 3:30pm", "08:00 to 09:30", "08:45 \ 11:45"
function rangeIn(line){
  line = String(line).replace(/(\d:\d{2})\s?(?:10|1o|lo|t0)\s?(\d{1,2}:\d{2})/gi, '$1 to $2').replace(/(?<![0-9:])(\d{1,2})(\d{2})\s?([ap]m)\b/gi, '$1:$2 $3');
  const r = /(?<![0-9:])(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\s*(?:[-–—~]|to|till|until|\\|\/|إلى|الى|حتى)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?![0-9])/i.exec(line);
  if (r && (r[2] != null || r[3] || r[5] != null || r[6])){
    const a = {h: +r[1], m: fixMin(+(r[2] || 0)), ap: r[3] ? r[3][0].toLowerCase() : ''}, b = {h: +r[4], m: fixMin(+(r[5] || 0)), ap: r[6] ? r[6][0].toLowerCase() : ''};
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
    // "09:30 02:00": a start time and how long it lasts
    if (!ts[1].ap && ts[1].h <= 5 && line[ts[1].i] === '0' && to24(ts[0]) >= 7 * 60){ from = to24(ts[0]); to = from + ts[1].h * 60 + ts[1].m; }
    else if (from > to && !ts[0].ap && !ts[1].ap && to + 720 > from) to += 720;      // "12:30 2:00" is 12:30–14:00
    else if (from > to && !ts[0].ap) from = to24(ts[0], 'a');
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
  else if ((m = /(?<![0-9:.])(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?![0-9])/.exec(line)) && (m[4].length === 4 || m[2] !== '.')){ { const ix = m.index; m = [m[0], m[1], m[3], m[4]]; m.index = ix; } d = +m[1]; mo = +m[2]; y = +m[3]; if (mo > 12 && d <= 12){ const t = d; d = mo; mo = t; } }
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
  // "lec.F1CR6", "Sec.F1CR6": the type, then the room
  let m = /\b(?:lec|sec|lab|tut)\.\s?([A-Z][A-Za-z0-9-]{1,10}\d[A-Za-z0-9]*)/i.exec(line);
  if (m) return {room: m[1], i: m.index, len: m[0].length};
  // "Venue A: ENG-G018", "Room: B 103", "Location BlockF1-F1A03"
  m = /\b(?:venue|room|location|hall|loc\.?)\s*(?:[A-Z]\s*)?[:#]\s*([A-Za-z0-9][A-Za-z0-9.\/-]{1,16})/i.exec(line);
  if (m && /\d/.test(m[1])) return {room: m[1], i: m.index, len: m[0].length};
  // OCR reads 0 as O inside a room too ("KOO1")
  m = /(?<![A-Za-z0-9_])([A-Z])[ -]?((?=[0-9O]*[0-9])[0-9O]{3})(?=[0OoA-Z]?\b|[^0-9])/.exec(line);
  if (m) return {room: m[1] + m[2].replace(/O/g, '0'), i: m.index, len: m[0].length};
  m = /\b(?:room|hall|lab|قاعة|مدرج)\s*[:#]?\s*([A-Za-z]?\d{1,4}[A-Za-z]?)\b(?![:.]\d)/i.exec(line);
  if (m) return {room: m[0].replace(/\s*[:#]\s*/, ' ').trim(), i: m.index, len: m[0].length};
  // "ENG-G018", "BlockF3-F3C09", "SB4-06": building, dash, room (not a code like MATH-201)
  m = /(?<![A-Za-z0-9])([A-Z][A-Za-z]{0,6}\d?)[-–]([A-Z]{0,3}\d{1,4}[A-Z]?\d{0,3})(?![A-Za-z0-9])/.exec(line);
  if (m && (/\d/.test(m[1]) || /[A-Z]/.test(m[2]))) return {room: m[1] + '-' + m[2], i: m.index, len: m[0].length};
  return null;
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

// Rows that have no day of their own get one. A day name written once for several rows (a merged cell)
// is usually in the middle of its rows, not on the first one. The day starts again where the time
// goes back (09:30 after 14:00), so the rows are cut there, and each run takes the day named inside it.
function assignDays(rows, labels){
  if (!rows.length) return rows;
  if (rows.every(r => r.day != null)) return rows;
  const runs = []; let st = 0;
  for (let i = 1; i <= rows.length; i++) if (i === rows.length || mins(rows[i].from) <= mins(rows[i - 1].from)){ runs.push([st, i]); st = i; }
  const out = [];
  let lastDay = null;
  for (const [a, z] of runs){
    const ls = labels.filter(l => l.pos > a - 1 && l.pos < z).sort((p, q) => p.pos - q.pos);
    if (!ls.length){ for (let i = a; i < z; i++) if (lastDay != null) out.push(Object.assign({}, rows[i], {day: lastDay})); continue; }
    // one run can hold two days when the times did not go back (Mon 08:00, Tue 12:30)
    const centred = ls[0].pos > a;            // the first name is not on the first row
    for (let i = a; i < z; i++){
      let d = ls[0].day;
      for (let k = 1; k < ls.length; k++){ const cut = centred ? (ls[k - 1].pos + ls[k].pos) / 2 : ls[k].pos - 0.01; if (i > cut) d = ls[k].day; }
      out.push(Object.assign({}, rows[i], {day: d}));
    }
    lastDay = ls[ls.length - 1].day;
  }
  return out;
}

/* ---------- text: lecture table and exam table ---------- */
// opts: {today:'YYYY-MM-DD', known:[codes the user already has]}
function parseText(text, opts){
  opts = opts || {};
  const res = {slots: [], exams: [], names: {}, notes: []};
  // each line, and its columns (tabs, bars or wide gaps) for rows without a code
  const pairs = String(text || '').replace(/\r/g, '').split('\n').map(l => { const a = arPlain(l); return [a.replace(/[\t|]+/g, '  ').replace(/[  ]+/g, ' ').trim(), a.split(/\t|\s*\|\s*|\s{2,}/).map(c => c.trim()).filter(Boolean)]; }).filter(p => p[0]);
  const lines = pairs.map(p => p[0]), colsAt = pairs.map(p => p[1]);
  let carryDay = null, carryDate = null, carryRange = null;
  const dlines = [];        // dates on lines of their own
  const docExam = EXAM_WORD.test(String(text || ''));      // an exam timetable: rows under a date line are exams
  const pend = [], labels = [];      // class rows, and the day names on rows or on lines of their own
  for (let li = 0; li < lines.length; li++){
    let line = lines[li];
    if (/^(id|name|faculty|major|semester|student)\s*[:：]/i.test(line) || /\bname\s*:/i.test(line) && /\bid\s*:/i.test(line)) continue;   // the student header line
    const date = dateIn(line, opts.today), codes = codesIn(line);
    let day = dayIn(line);
    const range = rangeIn(line.replace(date ? line.substr(date.i, date.len) : '\u0000', ' '));
    if (!codes.length && !range){
      // a day or date on a line of its own (merged cell) applies to the next rows
      if (day && line.length < 20){ carryDay = day.day; labels.push({day: day.day, pos: pend.length - 0.5}); }
      if (date && line.length < 45){ carryDate = date.date; carryRange = null; dlines.push({li, date: date.date}); }
      continue;
    }
    // "Slot 1 (08:00-11:00)", "Morning session 9:00 – 12:00": the time of the exam rows under it
    if (!codes.length && range && range.to && /^[\s\d()\[\].:,-]*(slot|session|period|shift|time|morning|afternoon|evening|الفترة|فترة)?[\s\d()\[\].:,-]*(slot|session|period|shift|morning|afternoon|evening|الفترة|فترة)?[\s\d()\[\].:,-]*$/i.test(line.slice(0, range.i) + ' ' + line.slice(range.i + range.len))){ carryRange = range; if (date) carryDate = date.date; continue; }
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
      name = name.replace(/^\(\d+\)\s*/, '');
      if (/^[A-Z]\s?\d{3}\b/.test(name) || /^[A-Z]{0,3}\d{0,3}\s*\(/.test(name) || name.length < 3 || /^[A-Za-z0-9]{1,2}$/.test(name)) name = '';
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
      // a row in columns: the subject is the column that is no time, room, person or type alone
      const cols = colsAt[li];
      if (cols.length >= 3){
        const person = /^(?:[اأ]\.?\s?د\.|[اأ]\.?\s?م\.?\s?د\.|[اأ]\.\s?م\.|م\.\s?م\.|م\.\s?د\.|م\.|د\.|dr\.?\s|prof\.?\s|eng\.?\s|mr\.?\s|mrs\.?\s|ms\.?\s)/i;
        const subj = cols.filter(c => !/^\(?\d/.test(c) && !rangeIn(c) && !dayIn(c) && !person.test(c) && !/^(hall|room|lab|c\.\s?lab|قاعة|مدرج|معمل)\b/i.test(c) && !/^[A-Z]?\d{1,4}[A-Z]?$/.test(c) && /[A-Za-z\u0600-\u06FF]{3}/.test(c));
        if (subj.length){
          // without a note in brackets ("(attendance and exam)", either way round) or a type word at the end
          const sj = subj.map(c => c.replace(/[()][^()]*[()]/g, ' ').replace(/[()]/g, ' ').replace(/\s+(lab|labs|lecture|lec|tutorials?|tut|section|sec)\.?\s*$/i, '').trim()).filter(c => /[A-Za-z\u0600-\u06FF]{3}/.test(c));
          if (!sj.length) continue;
          left = cleanName(sj[0]);
        }
      }
      code = left.slice(0, 40); name = '';
    }
    const isExam = !!date || (carryDate && !day && EXAM_WORD.test(line)) || (docExam && codes.length && !day);
    if (isExam){
      const d = date ? date.date : carryDate;
      if (date) carryDate = date.date;
      const rg = range || carryRange;
      const e = {code, name, date: d, from: rg ? rg.from : '', to: rg ? rg.to : '', room: room ? room.room : ''};
      if (/\bmid|ميد/i.test(line)) e.kind = 'mid'; else if (/\bfinal|فاينل|نهائي/i.test(line)) e.kind = 'final';
      if (!date) e._li = li;
      res.exams.push(e);
      continue;
    }
    if (!range || !range.to) continue;
    if (day){ carryDay = day.day; labels.push({day: day.day, pos: pend.length}); }
    pend.push({code, day: day ? day.day : null, from: range.from, to: range.to, type: type ? type.type : 'Lecture', room: room ? room.room : '', group});
  }
  // exam rows with their date on a line of its own: a header over the rows under it, or (when the first such row
  // comes before any date line) the rest of a date cell that wrapped onto the next line
  const orphans = res.exams.filter(e => e._li != null);
  if (orphans.length){
    const wrapped = dlines.length && orphans[0]._li < dlines[0].li;
    for (const e of orphans){
      if (wrapped){ const n = dlines.find(d => d.li > e._li); e.date = n ? n.date : e.date; }
      delete e._li;
    }
    res.exams = res.exams.filter(e => e.date);
  }
  res.slots = assignDays(pend, labels);
  return finish(res, opts);
}
// fix OCR slips in codes against the user's courses and the codes seen more often, then de-duplicate
const isCode = c => /^[A-Z]{2,4}[_-]?\d{3,4}[A-Za-z]?$/.test(c);
const letters = t => String(t).toUpperCase().replace(/[^A-Z]/g, '');
function finish(res, opts){
  // a row whose code the reader could not make out: find the course by its name, or drop it when the
  // rest of the picture has codes (it is noise then, not a course called "CIVAAO STRUCTURAL…")
  { const names = Object.assign({}, opts.names || {}, res.names), all = res.slots.concat(res.exams);
    const coded = all.filter(x => isCode(x.code)).length;
    const byName = Object.entries(names).filter(([c, n]) => isCode(c) && letters(n).length >= 5).sort((p, q) => q[1].length - p[1].length);
    const rescue = x => { if (isCode(x.code)) return true; const L = letters(x.code); const hit = byName.find(([c, n]) => L.includes(letters(n))); if (hit){ x.code = hit[0]; return true; } return coded < all.length * 0.6; };
    res.slots = res.slots.filter(rescue); res.exams = res.exams.filter(rescue); }
  const seen = {};
  for (const x of res.slots.concat(res.exams)) seen[x.code] = (seen[x.code] || 0) + 1;
  let real = Object.keys(seen).filter(c => /^[A-Z]{2,4}[_-]?\d{3,4}[A-Za-z]?$/.test(c));
  // "CSI121" is "CS121" read with a stray I (the 1 doubled): fold it into its twin first
  const alias = {};
  for (const c of real){
    const st = /^([A-Z]{2,3})[IL](\d{3}[A-Za-z]?)$/.exec(c), others = real.concat(opts.known || []).filter(x => x !== c);
    let tw = st && others.find(x => codeKey(x) === st[1] + st[2]);
    // a letter read twice ("CSS215") when the right code is in the same picture
    if (!tw){ const L = (c.match(/^[A-Z]+/) || [''])[0]; for (let i = 1; i < L.length && !tw; i++) if (L[i] === L[i - 1]){ const k = codeKey(c.slice(0, i) + c.slice(i + 1)); tw = others.find(x => codeKey(x) === k && ((opts.known || []).includes(x) || (seen[x] || 0) >= seen[c])); } }
    if (tw){ alias[c] = tw; seen[tw] = (seen[tw] || 0) + seen[c]; }
  }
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
  // a table with a row per hour: one class over the hours that follow each other
  const len = x => mins(x.to) - mins(x.from), same = (p, q) => p.code === q.code && p.day === q.day && p.type === q.type && (p.room || '') === (q.room || '') && (p.group || '') === (q.group || '');
  const short = x => len(x) <= 60 || x._joined;
  for (let again = true; again;){
    again = false;
    for (let i = 0; i < slots.length && !again; i++){
      const p = slots[i]; if (!short(p)) continue;
      const j = slots.findIndex(q => q !== p && same(p, q) && q.from === p.to && short(q));
      if (j >= 0){ p.to = slots[j].to; p._joined = true; slots.splice(j, 1); again = true; }
    }
  }
  for (const x of slots) delete x._joined;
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


/* ---------- grid timetable: days down the side and periods across (or the other way) ---------- */
// words: [{text, bbox}] from the OCR. Each class cell is placed by where its words sit: the day of its
// row (or column) and the period of its column (or row). A cell over two periods (a 3 h lab) spans both.
function parseGrid(words, opts){
  opts = opts || {};
  const W = (words || []).filter(w => w && w.text && w.text.trim() && w.bbox).map(w => ({t: arPlain(w.text.trim()), x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1}));
  const res = {slots: [], exams: [], names: {}, notes: []};
  if (W.length < 6) return res;
  const hs = W.map(w => w.y1 - w.y0).sort((a, b) => a - b), ch = hs[Math.floor(hs.length / 2)] || 10;
  // day labels, read loosely: OCR smears them ("Teecday", "Suanclay", "Wedmesday")
  const FULL = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const fuzzyDay = t => {
    const m = /^[\[(|'‘]*([A-Za-z]{3,11})[,.:;)\]|]*$/.exec(t); if (!m) return null;
    const d = dayIn(m[1]); if (d && d.len === m[1].length) return d.day;
    const x = m[1].toLowerCase(); if (x.length < 4 || !/(d|cl)[aeo]?[yvj]$|ay$/.test(x)) return null;
    let best = null, bd = 9; FULL.forEach((f, i) => { const v = levAll(x, f); if (v < bd){ bd = v; best = i; } });
    return bd <= (x.length >= 8 ? 3 : 2) && x[0] === FULL[best][0] ? best : null;
  };
  const dl = W.filter(w => fuzzyDay(w.t) != null).map(w => Object.assign(w, {day: fuzzyDay(w.t)}));
  // keep one label per day (the one in the label row/column)
  if (dl.length < 3) return res;
  const cx = w => (w.x0 + w.x1) / 2, cy = w => (w.y0 + w.y1) / 2;
  const spread = (a, f) => { const v = a.map(f); return Math.max.apply(null, v) - Math.min.apply(null, v); };
  const rowsAreDays = spread(dl, cy) > spread(dl, cx);
  // work in a frame where the days run down (a = across, b = down)
  const A = rowsAreDays ? cx : cy, B = rowsAreDays ? cy : cx;
  const ord = (p, q) => (p.y0 + p.y1) / 2 - (q.y0 + q.y1) / 2 > ch * 0.6 ? 1 : (q.y0 + q.y1) / 2 - (p.y0 + p.y1) / 2 > ch * 0.6 ? -1 : p.x0 - q.x0;
  const labA = Math.max.apply(null, dl.map(w => rowsAreDays ? w.x1 : w.y1));     // the end of the day labels
  const labA0 = Math.min.apply(null, dl.map(w => rowsAreDays ? w.x0 : w.y0));
  // an Arabic table has the day column on the right (times run right to left)
  const codeA = W.filter(w => codesIn(w.t).length).map(A).sort((p, q) => p - q), rtl = codeA.length > 0 && codeA[codeA.length >> 1] < labA0;
  const pastLabels = w => rtl ? (rowsAreDays ? w.x1 : w.y1) < labA0 + ch : (rowsAreDays ? w.x0 : w.y0) > labA - ch;
  const days = dl.slice().sort((p, q) => B(p) - B(q)).filter((w, i, a) => !a.slice(0, i).some(o => o.day === w.day)).map(w => ({day: w.day, b: B(w)}));
  if (days.length < 3) return res;
  // a label the reader lost leaves a double gap: put the day back from its neighbours (Friday may be left out)
  { const gs = []; for (let i = 1; i < days.length; i++) gs.push(days[i].b - days[i - 1].b); const g0 = Math.min.apply(null, gs.filter(g => g > ch * 2).concat([Infinity]));
    if (isFinite(g0)) for (let i = days.length - 1; i > 0; i--){ const k = Math.round((days[i].b - days[i - 1].b) / g0); if (k < 2) continue;
      const seq = []; for (let d = (days[i - 1].day + 1) % 7; d !== days[i].day && seq.length < 7; d = (d + 1) % 7) seq.push(d);
      const fill = seq.length === k - 1 ? seq : seq.length === k && seq.includes(5) ? seq.filter(d => d !== 5) : null;
      if (fill) days.splice(i, 0, ...fill.map((d, j) => ({day: d, b: days[i - 1].b + (days[i].b - days[i - 1].b) * (j + 1) / k}))); } }
  const firstB = days[0].b, stepB = (days[days.length - 1].b - firstB) / Math.max(1, days.length - 1);
  // the period labels: times above the first day (rows = days) or left of it (columns = days)
  let head = W.filter(w => !dl.includes(w) && B(w) < firstB - stepB * 0.4 && pastLabels(w) && (/\d/.test(w.t) || /^[ap]\.?m\.?$/i.test(w.t) || /^[-–—~]$/.test(w.t)));
  // only the header band (the line of times nearest the grid), not a title above it ("level 3", "2025/2024")
  if (rowsAreDays){ const tw = head.filter(w => /\d{1,2}[:.]\d{2}/.test(w.t)); if (tw.length >= 2){ const hb = Math.max.apply(null, tw.map(B)); head = head.filter(w => Math.abs(B(w) - hb) < ch * 2.2); } }
  const hc = []; for (const w of head.slice().sort((p, q) => A(p) - A(q))){ const c = hc[hc.length - 1]; if (c && A(w) - c.a1 < ch * (rowsAreDays ? 1.6 : 1.2)){ c.w.push(w); c.a1 = Math.max(c.a1, rowsAreDays ? w.x1 : w.y1); } else hc.push({w: [w], a0: rowsAreDays ? w.x0 : w.y0, a1: rowsAreDays ? w.x1 : w.y1}); }
  // "AM" / "PM" alone belongs to the time before it
  for (let i = hc.length - 1; i > 0; i--) if (!hc[i].w.some(w => /\d/.test(w.t))){ hc[i - 1].w.push(...hc[i].w); hc[i - 1].a1 = Math.max(hc[i - 1].a1, hc[i].a1); hc.splice(i, 1); }
  // a lone start next to a lone end is one period ("9.50" "-10.40" read as two words far apart)
  for (let i = hc.length - 2; i >= 0; i--){
    const t1 = hc[i].w.map(w => w.t).join(' '), t2 = hc[i + 1].w.map(w => w.t).join(' ');
    const lone = t => (t.match(/\d{1,2}[:.]\d{2}/g) || []).length === 1;
    if (lone(t1) && lone(t2) && hc[i + 1].a0 - hc[i].a1 < ch * 4){ hc[i].w.push(...hc[i + 1].w); hc[i].a1 = hc[i + 1].a1; hc.splice(i + 1, 1); }
  }
  const per = hc.map(c => { const t = c.w.slice().sort(ord).map(w => w.t).join(' '); const r = rangeIn(t); return r ? {a: (c.a0 + c.a1) / 2, from: r.from, to: r.to} : null; }).filter(Boolean);
  if (per.length < 2) return res;
  per.sort((p, q) => p.a - q.a);
  const gaps = []; for (let i = 1; i < per.length; i++) gaps.push(mins(per[i].from) - mins(per[i - 1].from));
  const step = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] || 90;
  for (let i = 0; i < per.length; i++) if (!per[i].to) per[i].to = hm(Math.floor((mins(per[i].from) + step) / 60), (mins(per[i].from) + step) % 60);
  // a period label the reader lost: put it back halfway between its neighbours
  { const ds = []; for (let i = 1; i < per.length; i++) ds.push(per[i].a - per[i - 1].a); const pmin = Math.min.apply(null, ds);
    for (let i = per.length - 1; i > 0; i--){ const n = mins(per[i].from) - mins(per[i - 1].from) > (mins(per[i - 1].to) - mins(per[i - 1].from)) * 1.5 ? Math.round((per[i].a - per[i - 1].a) / pmin) : 1; for (let k = n - 1; k >= 1; k--){ const f = mins(per[i - 1].from) + (mins(per[i].from) - mins(per[i - 1].from)) * k / n, t = f + (mins(per[i - 1].to) - mins(per[i - 1].from)); per.splice(i, 0, {a: per[i - 1].a + (per[i].a - per[i - 1].a) * k / n, from: hm(Math.floor(f / 60), Math.round(f) % 60), to: hm(Math.floor(t / 60), Math.round(t) % 60)}); } } }
  const pitchA = (per[per.length - 1].a - per[0].a) / Math.max(1, per.length - 1);
  // the cell words: past the labels, below the periods
  const cellW = W.filter(w => !dl.includes(w) && !head.includes(w) && B(w) > firstB - stepB * 0.55 && A(w) > per[0].a - pitchA * 0.55 && A(w) < per[per.length - 1].a + pitchA * 1.6);
  // the words of one cell stay together (code, type, room under each other); a cell over two periods sits between them
  const byDay = days.map(() => []);
  for (const w of cellW){
    let di = 0; for (let i = 1; i < days.length; i++) if (Math.abs(days[i].b - B(w)) < Math.abs(days[di].b - B(w))) di = i;
    if (Math.abs(days[di].b - B(w)) <= stepB * 0.75) byDay[di].push(w);
  }
  const blobs = [];
  byDay.forEach((ws, di) => {
    const par = ws.map((_, i) => i), f = i => par[i] === i ? i : (par[i] = f(par[i]));
    for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++){
      const p = ws[i], q = ws[j], gx = Math.max(p.x0, q.x0) - Math.min(p.x1, q.x1), gy = Math.max(p.y0, q.y0) - Math.min(p.y1, q.y1);
      if (gx < ch * 1.2 && gy < ch * 0.9) par[f(i)] = f(j);
    }
    const g = new Map(); ws.forEach((w, i) => { const r = f(i); if (!g.has(r)) g.set(r, []); g.get(r).push(w); });
    for (const list of g.values()){
      // two cells side by side can touch: split them around their codes
      const heads = list.filter(w => codesIn(w.t).length);
      if (heads.length < 2){ blobs.push({di, w: list}); continue; }
      const parts = heads.map(h => ({di, w: []}));
      for (const w of list){ let k = 0; for (let i = 1; i < heads.length; i++) if (Math.abs(A(heads[i]) - A(w)) < Math.abs(A(heads[k]) - A(w))) k = i; parts[k].w.push(w); }
      blobs.push(...parts);
    }
  });
  const nearest = a => { let pi = 0; for (let i = 1; i < per.length; i++) if (Math.abs(per[i].a - a) < Math.abs(per[pi].a - a)) pi = i; return pi; };
  const coded = blobs.filter(c => codesIn(c.w.slice().sort(ord).map(w => w.t).join(' ')).length);
  // words on the lines under a cell with no code of their own (doctor, "lec.F1CR6") belong to the cell above them
  const inCoded = new Set(coded.flatMap(c => c.w));
  const under = c => {
    const a0 = Math.min.apply(null, c.w.map(w => rowsAreDays ? w.x0 : w.y0)), a1 = Math.max.apply(null, c.w.map(w => rowsAreDays ? w.x1 : w.y1)), b1 = Math.max.apply(null, c.w.map(B));
    const next = coded.filter(o => o !== c && o.di === c.di && Math.min.apply(null, o.w.map(B)) > b1).map(o => Math.min.apply(null, o.w.map(B)));
    const stop = Math.min.apply(null, next.concat([Infinity]));
    return byDay[c.di].filter(w => !inCoded.has(w) && B(w) > b1 && B(w) < stop && A(w) > a0 - ch && A(w) < a1 + ch);
  };
  for (const c of coded){
    const ws = c.w.slice().sort(ord), cs0 = codesIn(ws.map(w => w.t).join(' ')), t = ws.concat(under(c).sort(ord)).map(w => w.t).join(' '), cs = codesIn(t);
    const mid = (Math.min.apply(null, ws.map(w => rowsAreDays ? w.x0 : w.y0)) + Math.max.apply(null, ws.map(w => rowsAreDays ? w.x1 : w.y1))) / 2;
    const pi = nearest(mid), off = (mid - per[pi].a) / pitchA;
    const taken = q => coded.some(o => o !== c && o.di === c.di && nearest((Math.min.apply(null, o.w.map(w => rowsAreDays ? w.x0 : w.y0)) + Math.max.apply(null, o.w.map(w => rowsAreDays ? w.x1 : w.y1))) / 2) === q);
    let p0 = pi, p1 = pi;
    // the cell's own borders on the picture say which periods it covers
    const cw = opts.cell && ws.find(w => codesIn(w.t).length), box = cw && opts.cell({bbox: {x0: cw.x0, x1: cw.x1, y0: cw.y0, y1: cw.y1}});
    const inBox = box ? per.map((q, i) => [q, i]).filter(([q]) => q.a > (rowsAreDays ? box.x0 : box.y0) && q.a < (rowsAreDays ? box.x1 : box.y1)).map(([, i]) => i) : [];
    if (inBox.length && inBox.includes(pi)){ p0 = inBox[0]; p1 = inBox[inBox.length - 1]; }
    else if (off > 0.3 && pi + 1 < per.length && !taken(pi + 1)) p1 = pi + 1; else if (off < -0.3 && pi > 0 && !taken(pi - 1)) p0 = pi - 1;
    const rest = t.slice(0, cs[0].i) + ' ' + t.slice(cs[0].i + cs[0].len), ty = typeIn(rest), rm = roomIn(rest.replace(/(?<![0-9:])\d{1,2}[:.]\d{2}/g, x => ' '.repeat(x.length)));
    // a cell that writes its own time ("Lab 14:00 - 17:00") is right whatever the rows say
    const own = rangeIn(rest);
    if (own && own.to){ res.slots.push({code: cs[0].code, day: days[c.di].day, from: own.from, to: own.to, type: ty ? ty.type : 'Lecture', room: rm ? rm.room : '', group: ''}); continue; }
    if (mins(per[p0].from) > mins(per[p1].from)){ const t = p0; p0 = p1; p1 = t; }        // right to left
    res.slots.push({code: cs[0].code, day: days[c.di].day, from: per[p0].from, to: per[p1].to, type: ty ? ty.type : 'Lecture', room: rm ? rm.room : '', group: ''});
  }
  res.slots.sort((p, q) => p.day - q.day || (p.from < q.from ? -1 : 1));
  return finish(res, opts);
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

// the table cell around a word, from the picture: spread from the background next to the word until the colour
// changes (the cell's border or the next cell's colour). img = {data, width, height} (RGBA); k = picture pixels per
// word unit. Returns the cell box in word units, or null when the fill runs away (no borders) or finds nothing.
function cellBoxer(img, k, tol0){
  if (!img || !img.data) return null;
  k = k || 1; const W = img.width, H = img.height, D = img.data, seen = new Uint8Array(W * H);
  const px = (x, y) => (y * W + x) * 4;
  const lum = i => D[i] * 0.299 + D[i + 1] * 0.587 + D[i + 2] * 0.114;
  const near = (i, r, g, b, tol) => Math.abs(D[i] - r) + Math.abs(D[i + 1] - g) + Math.abs(D[i + 2] - b) <= tol;
  const cache = new Map();
  return function(word){
    const b = word.bbox, x0 = Math.round(b.x0 * k), x1 = Math.round(b.x1 * k), y0 = Math.round(b.y0 * k), y1 = Math.round(b.y1 * k), h = Math.max(4, y1 - y0);
    // seed: a pixel beside the word in the cell's own colour (the most common colour around the word)
    const ring = [];
    for (let x = x0 - 2; x <= x1 + 2; x += 2) for (const y of [y0 - 3, y1 + 3]) ring.push([x, y]);
    for (let y = y0; y <= y1; y += 2) for (const x of [x0 - 4, x1 + 4]) ring.push([x, y]);
    const ok = ring.filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H);
    if (!ok.length) return null;
    const bins = new Map();
    for (const [x, y] of ok){ const i = px(x, y), kq = (D[i] >> 4) + ',' + (D[i + 1] >> 4) + ',' + (D[i + 2] >> 4); bins.set(kq, (bins.get(kq) || []).concat([[x, y]])); }
    const top = [...bins.values()].sort((p, q) => q.length - p.length)[0], [sx, sy] = top[0], si = px(sx, sy);
    const r = D[si], g = D[si + 1], bl = D[si + 2], ck = sx + ',' + sy;
    if (cache.has(ck)) return cache.get(ck);
    // the fill, on the picture (text is a wall too, but the fill goes round it)
    const tol = tol0 || 70, cap = W * H * 0.2, stack = [sy * W + sx], mark = [];
    let bx0 = sx, bx1 = sx, by0 = sy, by1 = sy, n = 0;
    seen[sy * W + sx] = 1; mark.push(sy * W + sx);
    while (stack.length){
      const q = stack.pop(), x = q % W, y = (q - x) / W; n++;
      if (n > cap) break;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nq = ny * W + nx; if (seen[nq]) continue;
        if (!near(nq * 4, r, g, bl, tol)){
          // a thin seam lighter than the cell (two filled boxes drawn side by side) is no border; a dark line is
          const fx = nx + dx, fy = ny + dy, fq = fy * W + fx;
          if (fx < 0 || fy < 0 || fx >= W || fy >= H || seen[fq] || !near(fq * 4, r, g, bl, tol) || lum(nq * 4) < lum(si) - 12) continue;
          seen[nq] = 1; mark.push(nq); seen[fq] = 1; mark.push(fq); stack.push(fq); continue;
        }
        seen[nq] = 1; mark.push(nq); stack.push(nq);
      }
    }
    for (const q of mark) seen[q] = 0;
    let box = null;
    // a fill that ran over a big part of the page found no border; one no bigger than the word found no cell
    if (n <= cap && (bx1 - bx0) < W * 0.6 && (by1 - by0) < H * 0.6 && (bx1 - bx0) >= (x1 - x0) && (by1 - by0) >= h)
      box = {x0: bx0 / k, x1: (bx1 + 1) / k, y0: by0 / k, y1: (by1 + 1) / k};
    cache.set(ck, box);
    return box;
  };
}
// a PDF page's text (pdf.js getTextContent items) as words with boxes in the rendered page's pixels (top-left origin),
// like the OCR words; vt = the page viewport's transform (it holds the scale, the page offset and any rotation)
function wordsFromPdf(items, vt){
  const out = [], mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const sc = Math.hypot(vt[0], vt[1]) || 1;
  for (const it of items || []){
    const str = String(it.str || ''); if (!str.trim() || !it.transform) continue;
    const t = mul(vt, it.transform), h = Math.hypot(t[2], t[3]) || 10, w = Math.abs(it.width || 0) * sc || str.length * h * 0.5;
    const x = t[4], yb = t[5], cw = w / Math.max(1, str.length);
    const re = /\S+/g; let m;
    while ((m = re.exec(str))){
      const x0 = x + m.index * cw;
      out.push({text: m[0], bbox: {x0, x1: x0 + m[0].length * cw, y0: yb - h * 0.85, y1: yb + h * 0.15}});
    }
  }
  return out;
}
// the best reading of a page of words: rows rebuilt from positions, or a grid
function parseWords(words, opts){
  const rows = linesFromWords(words);
  const score = r => r.slots.length + r.exams.length + 0.5 * r.exams.filter(e => e.from && e.to).length - 0.5 * r.exams.filter(e => !e.from).length + 0.1 * Object.keys(r.names).length;
  const g = parseGrid(words, opts); g.grid = true;
  const c = [[parseText(rows, opts), rows], [g, rows]].sort((p, q) => score(q[0]) - score(p[0]));
  const r = c[0][0]; r.raw = c[0][1]; return r;
}
return {cellBoxer, wordsFromPdf, parseWords, parseText, parseIcs, linesFromWords, parseGrid, parseAny, parseBlock, fromBlocks, findBlocks, columnsOf, codesIn, snapCode, rangeIn, dateIn, dayIn, roomIn, timesIn, guessKind, codeKey, canon};
});
