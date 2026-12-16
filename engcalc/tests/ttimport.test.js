// Checks the timetable import (js/ttimport.js) on OCR text of real university timetables (names and IDs removed),
// the blocks of a Google Calendar week screenshot, and on pasted text, CSV, HTML and .ics files.
const T = require('../js/ttimport.js');
const FX = require('./fixtures/timetables.json');
let fail = 0, n = 0;
const eq = (name, got, exp) => { n++; const ok = JSON.stringify(got) === JSON.stringify(exp); if (!ok){ fail++; console.log('FAIL', name, '\n  got', JSON.stringify(got), '\n  exp', JSON.stringify(exp)); } };
const O = {today: '2026-10-01'};
const slotStr = s => `${'SMTWTFS'[s.day]}${s.day} ${s.code} ${s.from}-${s.to} ${s.type} ${s.room}`;
const exStr = e => `${e.code} ${e.kind} ${e.date} ${e.from}-${e.to}${e.room ? ' ' + e.room : ''}`;

// the weekly timetable as the portal shows it (and as the calendar shows it): 19 classes
const WEEK = [
  'S6 ENG_201 08:00-09:30 Lecture K102', 'S6 CS215 09:30-11:00 Lecture K209', 'S6 MTH102 14:00-15:30 Tutorial K001',
  'S0 ENG_201 08:00-09:30 Lecture K312', 'S0 MTH106 11:00-12:30 Tutorial G202',
  'M1 MTH106 08:00-09:30 Lecture K312', 'M1 CS215 09:30-11:00 Lab K003', 'M1 CS215 11:00-12:30 Lecture K206',
  'T2 CS121 09:30-11:00 Lab C114', 'T2 ENG_201 12:30-14:00 Lecture K206', 'T2 CS102x 15:30-17:00 Lecture K203',
  'W3 CS121 08:00-09:30 Lecture K106', 'W3 MTH106 09:30-11:00 Lecture K203', 'W3 CS102x 11:00-12:30 Lab K410', 'W3 CS102x 14:00-15:30 Workshop K206',
  'T4 MTH102 08:00-09:30 Lecture K105', 'T4 MTH102 09:30-11:00 Lecture K312', 'T4 CS121 11:00-12:30 Lecture K206', 'T4 CS102x 15:30-17:00 Lecture K103'];
const sorted = a => a.slice().sort();

{
  const r = T.parseText(FX.weekly, O);
  eq('weekly: 19 classes, OCR slips fixed (csi21 → CS121, K1020 → K102)', sorted(r.slots.map(slotStr)), sorted(WEEK));
  eq('weekly: groups', r.slots.map(s => s.group).join(' '), 'O A A1 O B1 A A1 A A O A A A A1 A1 A A A A');
  eq('weekly: no exams', r.exams.length, 0);
}
{
  const r = T.parseText(FX.mids, O);
  eq('midterms', r.exams.map(exStr), ['CS121 mid 2026-11-07 09:00-10:30', 'CS215 mid 2026-11-08 15:00-16:30', 'ENG_201 mid 2026-11-09 15:00-16:30', 'MTH102 mid 2026-11-10 09:00-10:30', 'CS102x mid 2026-11-11 13:00-14:30', 'MTH106 mid 2026-11-12 11:00-12:30']);
  eq('midterm course names', r.names, {CS121: 'Digital Logic Design', CS215: 'Fundamentals of Database Systems', ENG_201: 'English For Research Purposes', MTH102: 'Calculus II', CS102x: 'Fundamentals Of Computing II', MTH106: 'Linear Algebra'});
}
{
  const r = T.parseText(FX.finals, O);
  eq('finals (3 h → Final, year rolls over to 2027)', r.exams.map(exStr), ['ENG_201 final 2026-12-28 08:45-11:45', 'MTH106 final 2026-12-30 08:45-11:45', 'MTH102 final 2027-01-02 08:45-11:45', 'CS215 final 2027-01-09 12:15-15:15', 'CS102x final 2027-01-14 08:45-12:45', 'CS121 final 2027-01-17 08:45-11:45']);
  eq('finals: "Calculus Il" → II', r.names.MTH102, 'Calculus II');
}
{
  const r = T.parseText(FX.mids_rooms, O);
  eq('exam table with rooms', r.exams.map(exStr), ['LIT200 mid 2026-11-08 11:00-12:30 B145', 'LN203 mid 2026-11-09 13:00-14:30 N307', 'TR200 mid 2026-11-10 13:00-14:30 N312', 'AR200 mid 2026-11-11 11:00-12:30 G315', 'ENG_201 mid 2026-11-12 09:00-10:30 A135', 'DSN202L mid 2026-11-12 15:00-16:30 A132']);
  eq('AR200 and TR200 stay apart', Object.keys(r.names).includes('AR200') && Object.keys(r.names).includes('TR200'), true);
  eq('name with a leading quote cleaned', r.names.LN203, 'Second Language Aquisition');
}
{
  // the OCR read the exam table column by column: rows rebuilt from the word boxes
  const text = T.linesFromWords(FX.words);
  eq('rows rebuilt from words', text.split('\n').filter(l => /Nov/.test(l)).length, 6);
  const r = T.parseText(text, O);
  eq('rebuilt rows parse', r.exams.map(exStr).join(' | '), 'LIT200 mid 2026-11-08 11:00-12:30 B145 | LN203 mid 2026-11-09 13:00-14:30 N307 | TR200 mid 2026-11-10 13:00-14:30 N312 | AR200 mid 2026-11-11 11:00-12:30 G315 | ENG_201 mid 2026-11-12 09:00-10:30 A135 | DSN202L mid 2026-11-12 15:00-16:30 A132');
}
{
  // Google Calendar week: 19 class blocks + a reminder ("Gym") that is not a class
  const C = FX.calendar;
  const r = T.fromBlocks(C.blocks, C.width, {});
  // the same 19 classes as the table (the student typed K312 for one room in the calendar)
  eq('calendar: same 19 classes as the table', sorted(r.slots.map(slotStr)), sorted(WEEK.map(s => s.replace('T4 MTH102 08:00-09:30 Lecture K105', 'T4 MTH102 08:00-09:30 Lecture K312'))));
  eq('calendar: reminder skipped', r.slots.some(s => /Gym/.test(s.code)), false);
  const cols = T.columnsOf(C.blocks.map(b => Object.assign({}, b)), C.width, {});
  eq('calendar: day columns (Fri = 5 is the reminder)', cols.join(''), '50136412364013423624');
  const r2 = T.fromBlocks(C.blocks, C.width, {firstDay: 6});
  eq('calendar: first column Saturday shifts every day', r2.slots.find(s => s.code === 'ENG_201' && s.room === 'K312').day, 6);
}
{
  // block text with OCR slips
  const b = T.parseBlock('CS102x ~ Lecture (A)\n| K203\n\n3:30 - Spm\n\nK203 0\n');
  eq('block: "3:30 - Spm" → 15:30–17:00', [b.code, b.type, b.from, b.to, b.room, b.group].join(' '), 'CS102x Lecture 15:30 17:00 K203 A');
  const c = T.parseBlock('MTH102 - Tutorial\n(A1) | KOO1\n\n2 - 3:30pm\nKO010');
  eq('block: KOO1 → K001, 2 – 3:30pm', [c.code, c.type, c.from, c.to, c.room, c.group].join(' '), 'MTH102 Tutorial 14:00 15:30 K001 A1');
  const d = T.parseBlock('MTH106 - Tutorial\n(81) | G202\n\n11am - 12:30pm\nG202 A');
  eq('block: 11am – 12:30pm, (81) → B1', [d.from, d.to, d.group].join(' '), '11:00 12:30 B1');
}

// time ranges
const rg = s => { const r = T.rangeIn(s); return r ? `${r.from}-${r.to}` : null; };
eq('range From/to', rg('From 08:00 to 09:30'), '08:00-09:30');
eq('range am → pm', rg('11am – 12:30pm'), '11:00-12:30');
eq('range 12:30 – 2pm', rg('12:30 – 2pm'), '12:30-14:00');
eq('range 8 – 9:30am', rg('8 – 9:30am'), '08:00-09:30');
eq('range backslash', rg('12:15\\ 15:15'), '12:15-15:15');
eq('range afternoon without am/pm', rg('2:00 - 3:30'), '14:00-15:30');
eq('range 24 h', rg('13:00-14:30'), '13:00-14:30');
eq('range Arabic', rg('من 9:00 إلى 10:30'), '09:00-10:30');

// dates
const dt = s => (T.dateIn(s, '2026-10-01') || {}).date;
eq('date "Monday, 28 Dec, 2026"', dt('Monday, 28 Dec, 2026'), '2026-12-28');
eq('date "Dec 28, 2026"', dt('Dec 28, 2026'), '2026-12-28');
eq('date 28/12/2026', dt('28/12/2026'), '2026-12-28');
eq('date ISO', dt('2026-12-28'), '2026-12-28');
eq('date with no year in October → this year', dt('28 Dec'), '2026-12-28');
eq('date "5 Jan" seen in December → next year', (T.dateIn('5 Jan', '2026-12-16') || {}).date, '2027-01-05');
eq('date 12/28/2026 (month first)', dt('12/28/2026'), '2026-12-28');

// codes
const cs = s => T.codesIn(s).map(c => c.code);
eq('codes', cs('ENG_201 CS102x DSN202L MTH 106 cs215'), ['ENG_201', 'CS102x', 'DSN202L', 'MTH106', 'CS215']);
eq('code OCR csi21 → CS121', cs('C1140 csi21 Lab A'), ['CS121']);
eq('code OCR MTHI06 → MTH106', cs('MTHI06 Lecture'), ['MTH106']);
eq('not a code: Fall 2026, ID: 2625', cs('Semester: 91 Fall 2026  ID 2625'), []);
eq('snap C8121 → CS121', T.snapCode('C8121', ['CS121', 'CS215']), 'CS121');
eq('snap keeps a different course', T.snapCode('AR200', ['TR200']), 'AR200');
eq('snap the user\'s spelling', T.parseText('Monday From 08:00 to 09:30 K102 cs215 Lecture A', {known: ['CS215']}).slots[0].code, 'CS215');

// pasted / CSV / HTML / Arabic / no codes
{
  const paste = 'Day\tTime\tRoom\tCourse\tType\nSunday\tFrom 10:00 to 11:30\tB204 O\tPHY101\tLecture\tA\n\tFrom 12:00 to 13:30\tB110 O\tPHY101\tLab\tA1\nMonday\tFrom 09:00 to 10:30\tA001\tCHE102\tTutorial\tB';
  const r = T.parseAny(paste, O);
  eq('paste: day carried to the next row', r.slots.map(slotStr), ['S0 PHY101 10:00-11:30 Lecture B204', 'S0 PHY101 12:00-13:30 Lab B110', 'M1 CHE102 09:00-10:30 Tutorial A001']);
}
{
  const csv = 'course,day,from,to,type,room\nMATH201,Tuesday,09:00,10:30,Lecture,B12\nMATH201,Thursday,11:00,12:30,Section,Lab 3';
  const r = T.parseAny(csv, O);
  eq('csv', r.slots.map(s => `${s.day} ${s.code} ${s.from}-${s.to} ${s.type}`), ['2 MATH201 09:00-10:30 Lecture', '4 MATH201 11:00-12:30 Section']);
}
{
  const html = '<table><tr><th>Exam Day</th><th>Course ID</th><th>Course Name</th><th>Start</th><th>End</th></tr><tr><td>Sunday, 3 Jan, 2027</td><td>EE201</td><td>Circuits &amp; Systems</td><td>09:00</td><td>12:00</td></tr></table>';
  const r = T.parseAny(html, O);
  eq('html exam table', r.exams.map(exStr), ['EE201 final 2027-01-03 09:00-12:00']);
  eq('html entity in name', r.names.EE201, 'Circuits & Systems');
}
{
  const ar = 'السبت 09:00 10:30 MTH101 محاضرة\nالأحد 11:00 12:30 MTH101 سكشن';
  const r = T.parseAny(ar, O);
  eq('Arabic day names', r.slots.map(s => `${s.day} ${s.code} ${s.from} ${s.type}`), ['6 MTH101 09:00 Lecture', '0 MTH101 11:00 Section']);
}
{
  const r = T.parseAny('Calculus II, Monday, 09:00, 10:30\nPhysics Lab, Wednesday, 13:00, 15:00', O);
  eq('course names without codes', r.slots.map(s => `${s.day} ${s.code} ${s.from}-${s.to} ${s.type}`), ['1 Calculus II 09:00-10:30 Lecture', '3 Physics 13:00-15:00 Lab']);
}
{
  const r = T.parseAny('Midterm  MTH102  Sat 14 Nov 2026  10:00 - 13:00', O);
  eq('the word Midterm wins over the length', r.exams.map(e => e.kind + ' ' + e.date), ['mid 2026-11-14']);
}

// .ics from Google Calendar
{
  const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART;TZID=Africa/Cairo:20261003T080000', 'DTEND;TZID=Africa/Cairo:20261003T093000', 'RRULE:FREQ=WEEKLY;UNTIL=20270101', 'SUMMARY:ENG_201 – Lecture (O)', 'LOCATION:K102 O', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20261104T090000', 'DTEND:20261104T103000', 'SUMMARY:CS121 Midterm exam', 'LOCATION:Hall B145', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20261105T180000', 'DTEND:20261105T190000', 'SUMMARY:Dentist', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261106', 'SUMMARY:Holiday', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const r = T.parseAny(ics, O);
  eq('ics weekly class', r.slots.map(slotStr), ['S6 ENG_201 08:00-09:30 Lecture K102']);
  eq('ics exam', r.exams.map(exStr), ['CS121 mid 2026-11-04 09:00-10:30 B145']);
}


// learned from 120 generated timetables (fonts, sizes, dark mode, tilt, JPEG) read by the real OCR
{
  // grid: days down the side, periods across; a 3 h lab spans two periods
  const words = [], put = (t, x, y) => words.push({text: t, bbox: {x0: x, y0: y, x1: x + t.length * 11, y1: y + 18}});
  put('Day', 20, 20); ['08:00-09:30', '09:30-11:00', '11:00-12:30', '12:30-14:00'].forEach((t, i) => put(t, 150 + i * 160, 20));
  ['Saturday', 'Sunday', 'Monday'].forEach((d, i) => put(d, 20, 100 + i * 90));
  const cell = (code, type, room, col, row, span) => { const x = 150 + col * 160 + (span ? 110 : 0); put(code, x, 80 + row * 90); put(type, x, 100 + row * 90); put(room, x, 120 + row * 90); };
  cell('CS215', 'Lecture', 'K206', 0, 0); cell('MTH106', 'Tutorial', 'G202', 2, 0); cell('PHY101', 'Lab', 'B110', 1, 1, true); cell('ENG_201', 'Section', 'A101', 3, 2);
  const r = T.parseGrid(words, O);
  eq('grid: days in rows', r.slots.map(slotStr), ['S0 PHY101 09:30-12:30 Lab B110', 'M1 ENG_201 12:30-14:00 Section A101', 'S6 CS215 08:00-09:30 Lecture K206', 'S6 MTH106 11:00-12:30 Tutorial G202']);
  // the same timetable turned: days across, periods down, 12 h times on two lines
  const w2 = [], p2 = (t, x, y) => w2.push({text: t, bbox: {x0: x, y0: y, x1: x + t.length * 11, y1: y + 18}});
  p2('Time', 20, 20); ['Sun', 'Mon', 'Tue'].forEach((d, i) => p2(d, 200 + i * 170, 20));
  [['8:00', 'AM', '9:30', 'AM'], ['9:30', 'AM', '11:00', 'AM'], ['11:00', 'AM', '12:30', 'PM']].forEach((t, i) => { p2(t[0], 20, 90 + i * 100); p2(t[1], 80, 90 + i * 100); p2(t[2], 20, 112 + i * 100); p2(t[3], 80, 112 + i * 100); });
  p2('CS121', 200, 80); p2('Lab', 200, 101); p2('C114', 200, 122);
  p2('MTH102', 370, 280); p2('Lecture', 370, 301); p2('K312', 370, 322);
  eq('grid: days in columns', T.parseGrid(w2, O).slots.map(slotStr), ['S0 CS121 08:00-09:30 Lab C114', 'M1 MTH102 11:00-12:30 Lecture K312']);
}
{
  // a day written once in a merged cell, in the middle of its rows
  const t = 'Day Course Time Room\nCS215 Database 09:30 - 11:00 K209\nSun ARCH305 Design 11:00 - 12:30 C403\nCS102x Computing 12:30 - 14:00 N449\nTue PHY101 Physics 08:00 - 09:30 G114\nCS215 Database 09:30 - 11:00 C136';
  eq('merged day cells (centred)', T.parseText(t, O).slots.map(s => s.day + ' ' + s.code), ['0 CS215', '0 ARCH305', '0 CS102x', '2 PHY101', '2 CS215']);
  const u = 'Mon CS215 09:30 - 11:00 K209\nARCH305 11:00 - 12:30 C403\nWed PHY101 08:00 - 09:30 G114\nCS215 09:30 - 11:00 C136\nCS102x 12:30 - 14:00 N449';
  eq('merged day cells (on the first row)', T.parseText(u, O).slots.map(s => s.day + ' ' + s.code), ['1 CS215', '1 ARCH305', '3 PHY101', '3 CS215', '3 CS102x']);
}
eq('code with a hyphen', T.codesIn('MATH-201 Calculus').map(c => c.code), ['MATH-201']);
eq('"Fri 13 Nov" is not a code', T.codesIn('Fri 13 Nov 2026 CSE331 Operating Systems').map(c => c.code), ['CSE331']);
eq('OCR C5215 → CS215', T.codesIn('2026-11-23 C5215 Database').map(c => c.code), ['CS215']);
eq('OCR HUMI101 → HUM101', T.codesIn('Sun 15 Nov 2026 HUMI101').map(c => c.code), ['HUM101']);
eq('OCR CSS215 → CS215 when CS215 is there too', T.parseText('Mon From 09:30 to 11:00 K003 css215 Lab\nMon From 11:00 to 12:30 K206 cs215 Lecture\nSat From 09:30 to 11:00 K209 cs215 Lecture', O).slots.map(s => s.code), ['CS215', 'CS215', 'CS215']);
eq('OCR "11:06" → 11:00', rg('11:06AM-12:30PM'), '11:00-12:30');
eq('OCR "to" read as 10', rg('From 12:301015:30'), '12:30-15:30');
eq('OCR time with no colon', rg('1230PM-2:00PM'), '12:30-14:00');
eq('12:30 2:00 is the afternoon', rg('12:30 2:00'), '12:30-14:00');
eq('a row with an unreadable code is found by its name', T.parseText('Sun ARCH305 Architectural Design 09:30 - 11:00 N305\nSun CIva4ao Structural Analysis 11:00 - 12:30 N282\nMon CIV240 Structural Analysis 09:30 - 11:00 N302', O).slots.map(s => s.code), ['ARCH305', 'CIV240', 'CIV240']);

// layouts from real university timetables (written here from scratch in the same shape)
{
  const ex = T.parseText('Exam Code Description Date Day Time Length Location\n023042/01/ACT00231432 MATH1024/Math Methods for Civil Eng/Exam 2 30/05/2025 Friday 09:30 02:00 BlockF3-F3C09', O).exams;
  eq('4-digit code, start time + length, building-room', ex.map(e => [e.code, e.date, e.from, e.to, e.room].join(' ')), ['MATH1024 2025-05-30 09:30 11:30 BlockF3-F3C09']);
  const ex2 = T.parseText('FINAL EXAMINATION TIMETABLE\nTIME COURSE CODE COURSE TITLE ROOM\nDAY 1 Monday 3 November, 2025\nMORNING SESSION\n8:50 am – 12:00 pm BNAP101 Anatomy and Physiology B200\n1:30 pm – 4:40 pm ACC304 Auditing B103 & B104\nDAY 2 Tuesday 4 November, 2025\n8:50 am – 12:00 pm CHE313 Applied Chemistry B200', O).exams;
  eq('exam rows under a date line', ex2.map(e => [e.code, e.date, e.from, e.to, e.room].join(' ')), ['BNAP101 2025-11-03 08:50 12:00 B200', 'ACC304 2025-11-03 13:30 16:40 B103', 'CHE313 2025-11-04 08:50 12:00 B200']);
  const ex3 = T.parseText('End Semester Examination Schedule\n16-11-2025, Sunday\nSlot 1 (08:00-11:00)\nCourse Code Venue\nBSE656(94) L7(OROS)\nCS682(45) L1(OROS)\nSlot 3 (17:00-20:00)\nCE785M(13) L6(OROS)', O).exams;
  eq('exam rows under a date and a slot line', ex3.map(e => [e.code, e.date, e.from, e.to, e.name || '-'].join(' ')), ['BSE656 2025-11-16 08:00 11:00 -', 'CS682 2025-11-16 08:00 11:00 -', 'CE785M 2025-11-16 17:00 20:00 -']);
  const ex4 = T.parseText('Midterm Examination Schedule\nCourse Code Course Title Time\n2026 MTH106 Linear Algebra 09:00 - 10:30\nNovember 21,\n2026 PHY101 Physics I 09:00 - 10:30\nNovember 24,', O).exams;
  eq('a date cell wrapped under its row', ex4.map(e => e.code + ' ' + e.date), ['MTH106 2026-11-21', 'PHY101 2026-11-24']);
  const cl = T.parseText('Hall\tTeacher\tSubject\tHour\tDay\nHall 1\tا.م. يسار نوري\tDigital Logic\t08:30-09:30\tاﻻﺣــــﺪ\nHall 1\tا.م. يسار نوري\tDigital Logic\t09:30-10:30\nHall 1\tا.م. يسار نوري\tDigital Logic (Tutorials)\t10:30-11:30\nC. lab\tم.د. ايمن\tEngineering Programming lab\t12:30-01:30', O).slots;
  eq('no codes: the subject column; hours joined; Arabic presentation forms', cl.map(slotStr), ['S0 Digital Logic 08:30-10:30 Lecture Hall 1', 'S0 Digital Logic 10:30-11:30 Tutorial Hall 1', 'S0 Engineering Programming 12:30-13:30 Lab ']);
  eq('a time with dots is no date', T.dateIn('4.20-5.10', '2026-12-16'), null);
  eq('"Venue B: ENG-2002" is a room, not a code', T.codesIn('MP120 Venue A: ENG-G018 Venue B: ENG-2002').map(c => c.code), ['MP120']);
  eq('"Team 4 - 6: ENG AC203" is a room', T.codesIn('Team 4 - 6: ENG AC203').map(c => c.code), []);
  eq('a year is no code', T.codesIn('Semester 1 Term 2025 Fall 2026').map(c => c.code), []);
  eq('"Lab 14:00" is no room', T.roomIn('Lab 14:00 - 17:00'), null);
  eq('lec.F1CR6 / Sec.F1CR6', [T.roomIn('lec.F1CR6').room, T.typeIn ? 'x' : 'x'], ['F1CR6', 'x']);
}
{
  // PDF text items: pdf.js gives a transform per item (bottom-left origin); the viewport flips and scales it
  const ws = T.wordsFromPdf([{str: 'CS101 Lecture', transform: [10, 0, 0, 10, 50, 700], width: 65}], [2, 0, 0, -2, 0, 1584]);
  eq('PDF items to words', ws.map(w => w.text + '@' + Math.round(w.bbox.x0) + ',' + Math.round(w.bbox.y1)), ['CS101@100,187', 'Lecture@160,187']);
}
{
  // an Arabic-style grid: days on the right, periods right to left, 12 h times with dots, type and room on the line under
  const w = [], p = (t, x, y) => w.push({text: t, bbox: {x0: x, y0: y, x1: x + t.length * 9, y1: y + 16}});
  p('Day', 900, 20); ['9.00 -9.50', '9.50 -10.40', '10.50 -11.40', '11.40 – 12.30', '12.40 - 1.30'].forEach((t, i) => { const x = 780 - i * 150; t.split(' ').forEach((q, k) => p(q, x + k * 50, 20)); });
  p('Sun.', 900, 100); p('Mon.', 900, 200); p('Tue.', 900, 300);
  p('CSE304-Electromagnetic', 620, 90); p('lec.F1CR6', 640, 120);
  p('CSE301-Communication', 170, 190); p('Sec.F1CR6', 190, 220);
  eq('grid right to left', T.parseGrid(w, O).slots.map(slotStr), ['S0 CSE304 09:50-10:40 Lecture F1CR6', 'M1 CSE301 12:40-13:30 Section F1CR6']);
}
{
  // cell borders on the picture give a class its real length: a cell over three periods, with a light seam inside
  const W = 900, H = 400, data = new Uint8ClampedArray(W * H * 4).fill(255);
  const box = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ const q = (y * W + x) * 4; data[q] = c[0]; data[q + 1] = c[1]; data[q + 2] = c[2]; } };
  for (let y = 40; y <= 340; y += 100) box(0, y, W - 1, y, [0, 0, 0]);         // row lines
  box(100, 0, 100, H - 1, [0, 0, 0]);
  box(301, 0, 301, H - 1, [0, 0, 0]);
  box(101, 141, 300, 339, [150, 80, 200]);                                     // one purple cell over rows 2-3 (09:00-11:00)
  box(101, 240, 300, 240, [180, 125, 215]);                                    // a light seam where two boxes meet
  const cell = T.cellBoxer({data, width: W, height: H}, 1);
  const w = [], p = (t, x, y) => w.push({text: t, bbox: {x0: x, y0: y, x1: x + t.length * 9, y1: y + 16}});
  p('Time', 10, 10); p('Mon', 200, 10); p('Tue', 400, 10); p('Wed', 600, 10);
  [['8:00', '9:00', 80], ['9:00', '10:00', 180], ['10:00', '11:00', 280]].forEach(([a, b, y]) => { p(a, 5, y); p('-', 45, y); p(b, 55, y); });
  p('ECSE1104', 200, 230); p('(Lecture)', 200, 250);
  const b = cell({bbox: {x0: 200, x1: 272, y0: 230, y1: 246}});
  eq('cell box crosses a light seam, stops at dark lines', b && [b.y0, b.y1].join('-'), '141-340');
  eq('grid: class over the cell\'s periods', T.parseGrid(w, Object.assign({}, O, {cell})).slots.map(slotStr), ['M1 ECSE1104 09:00-11:00 Lecture ']);
}

// rows and blocks on images
{
  const W = 300, H = 200, data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++){ data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 20; data[i * 4 + 3] = 255; }
  const box = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ const p = (y * W + x) * 4; data[p] = c[0]; data[p + 1] = c[1]; data[p + 2] = c[2]; } };
  box(10, 20, 60, 60, [200, 170, 100]); box(110, 20, 160, 60, [100, 110, 170]); box(110, 63, 160, 100, [170, 100, 80]);
  box(30, 30, 40, 34, [10, 10, 10]);          // dark text inside a block
  box(0, 150, 299, 151, [230, 80, 70]);       // the red "now" line
  const b = T.findBlocks({width: W, height: H, data});
  eq('findBlocks: three event blocks, not the red line', b.map(x => [x.x0, x.y0, x.x1, x.y1].join(',')), ['10,20,60,60', '110,20,160,60', '110,63,160,100']);
}

console.log(`${n - fail}/${n} timetable import checks passed`);
if (fail) process.exit(1);
