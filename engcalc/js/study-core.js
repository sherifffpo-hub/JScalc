/* Study system engine: XP, levels, ranks, task status, spaced review, exam readiness, grades,
   attendance, study priority, streaks and the focus timer. No DOM: runs in the browser and in Node.
   XP is always recomputed from the data, so edits and deletes fix the totals by themselves. */
(function(root, factory){
  const S = factory();
  if (typeof module === 'object' && module.exports) module.exports = S;
  else { root.EC = root.EC || {}; root.EC.studyCore = S; }
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';
const DAY = 86400000;
const pad2 = n => String(n).padStart(2, '0');
// dates are 'YYYY-MM-DD' in local time
const dstr = t => { const d = new Date(t); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const dparse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const addDays = (s, n) => { const d = new Date(dparse(s)); d.setDate(d.getDate() + n); return dstr(d.getTime()); };
const daysBetween = (a, b) => Math.round((dparse(b) - dparse(a)) / DAY);

const DEFAULT_SETTINGS = {dailyMin: 60, absenceLimit: 25, scale: [['A', 90], ['A-', 85], ['B+', 80], ['B', 75], ['B-', 70], ['C+', 65], ['C', 60], ['C-', 55], ['D', 50], ['F', 0]]};
// task difficulty -> XP
const DIFF = {easy: 15, medium: 30, hard: 60};
const DIFF_NAMES = {easy: 'Easy', medium: 'Medium', hard: 'Hard'};
const EXAM_DEF = {mid: {max: 20, weight: 25, title: 'Midterm'}, final: {max: 40, weight: 40, title: 'Final'}};
const POWER = [0, 0.6, 1];
const REVIEW_GAPS = [1, 3, 7];
const RANKS = [
  {rank: 'E', from: 1, color: '#8B95A7', title: 'Beginner'},
  {rank: 'D', from: 10, color: '#4CC38A', title: 'Learner'},
  {rank: 'C', from: 20, color: '#3DA9FF', title: 'Achiever'},
  {rank: 'B', from: 35, color: '#8F7BFF', title: 'Scholar'},
  {rank: 'A', from: 50, color: '#FF9F43', title: 'Expert'},
  {rank: 'S', from: 70, color: '#FF4D6A', title: 'Master'}
];

/* ---------- levels ---------- */
const need = L => Math.round(80 * Math.pow(L, 1.35));
function levelOf(xp){
  let L = 1, left = Math.max(0, Math.floor(xp));
  while (left >= need(L)){ left -= need(L); L++; }
  return {level: L, into: left, need: need(L), pct: left / need(L)};
}
const rankOf = level => { let r = RANKS[0]; for (const k of RANKS) if (level >= k.from) r = k; return r; };
const intStat = xp => 10 + Math.floor(Math.max(0, xp) / 150);

/* ---------- tasks ---------- */
const taskXP = t => t.xp != null ? t.xp : DIFF[t.difficulty || 'medium'];
function taskStatus(t, now){
  if (t.done) return t.end && t.doneAt > t.end + 60000 ? 'late' : 'done';
  if (t.end && now > t.end) return 'failed';
  if (t.start && now < t.start) return 'upcoming';
  return 'open';
}

/* ---------- lectures and spaced review ---------- */
const lecPower = l => POWER[l.status || 0];
// the next review due for a lecture: {k, date} or null when none is left
function nextReview(l){
  if (!l.studiedAt || (l.status || 0) === 0) return null;
  const k = (l.reviews || []).length; if (k >= REVIEW_GAPS.length) return null;
  return {k, date: addDays(l.studiedAt, REVIEW_GAPS[k])};
}
const reviewDue = (l, today) => { const r = nextReview(l); return !!r && r.date <= today; };
// cycle Not started -> Studied -> Revised -> Not started
function cycleLecture(l, today){
  const o = Object.assign({}, l);
  const s = o.status || 0;
  if (s === 0){ o.status = 1; o.studiedAt = today; o.reviews = []; }
  else if (s === 1){ o.status = 2; o.revisedAt = today; }
  else { o.status = 0; o.studiedAt = null; o.revisedAt = null; o.reviews = []; }
  return o;
}
function syllabusProgress(lectures){ if (!lectures.length) return null; return lectures.reduce((s, l) => s + lecPower(l), 0) / lectures.length; }

/* ---------- exams and grades ---------- */
const examMax = e => e.max != null && e.max !== '' ? +e.max : (EXAM_DEF[e.kind] || {}).max || 100;
const graded = e => e.score != null && e.score !== '' && isFinite(+e.score);
function readiness(exam, lectures){
  const lecs = exam.lectures && exam.lectures.length ? lectures.filter(l => exam.lectures.includes(l.id)) : lectures.filter(l => l.course === exam.course);
  const lec = lecs.length ? syllabusProgress(lecs) : null;
  const todo = exam.todo || [], td = todo.length ? todo.filter(x => x.done).length / todo.length : null;
  if (lec != null && td != null) return 0.75 * lec + 0.25 * td;
  return lec != null ? lec : td;
}
// weights: mid/final have their own; coursework items without a weight share what is left of cwWeight
function examWeights(exams, cs){
  const cw = exams.filter(e => e.kind === 'cw'), fixed = cw.filter(e => e.weight != null && e.weight !== '').reduce((s, e) => s + +e.weight, 0);
  const free = cw.filter(e => e.weight == null || e.weight === ''), share = free.length ? Math.max(0, ((cs && cs.cwWeight != null ? cs.cwWeight : 35) - fixed)) / free.length : 0;
  const w = new Map();
  for (const e of exams) w.set(e.id, e.kind === 'cw' ? (e.weight != null && e.weight !== '' ? +e.weight : share) : (e.weight != null && e.weight !== '' ? +e.weight : (EXAM_DEF[e.kind] || {}).weight || 0));
  return w;
}
const letterOf = (pct, scale) => { for (const [l, m] of scale) if (pct >= m) return l; return scale[scale.length - 1][0]; };
function standing(exams, cs, scale){
  scale = scale || DEFAULT_SETTINGS.scale;
  const W = examWeights(exams, cs);
  let earned = 0, gw = 0;
  for (const e of exams) if (graded(e)){ const w = W.get(e.id) || 0; earned += +e.score / examMax(e) * w; gw += w; }
  const pct = gw ? earned / gw * 100 : null;
  const out = {earned, gradedWeight: gw, pct, letter: pct == null ? null : letterOf(pct, scale), needFinal: null};
  const fin = exams.find(e => e.kind === 'final');
  if (fin && !graded(fin)){
    const target = (scale.find(s => s[0] === (cs && cs.target || 'A')) || scale[0])[1];
    const cur = pct == null ? 75 : pct;
    let pts = earned, rest = 0;
    for (const e of exams) if (e !== fin && !graded(e)){ pts += (W.get(e.id) || 0) * cur / 100; }
    const fw = W.get(fin.id) || 0, total = [...W.values()].reduce((s, x) => s + x, 0);
    if (fw > 0) out.needFinal = (target / 100 * total - pts) / fw * 100;
    void rest;
  }
  return out;
}

/* ---------- attendance ---------- */
function attendanceOf(courseId, attendance, slots, settings){
  const recs = attendance.filter(a => a.course === courseId);
  const present = recs.filter(a => a.status === 'present').length, absent = recs.filter(a => a.status === 'absent').length;
  const perWeek = slots.filter(s => s.course === courseId).length;
  const allowed = Math.floor(perWeek * 14 * (settings || DEFAULT_SETTINGS).absenceLimit / 100);
  return {present, absent, pct: present + absent ? present / (present + absent) * 100 : null, perWeek, allowed, near: allowed > 0 ? absent >= allowed - 1 : absent > 0};
}

/* ---------- XP ---------- */
function computeXP(D, now){
  const byDay = {}, events = [];
  const add = (date, xp, what) => { if (!xp || !date) return; byDay[date] = (byDay[date] || 0) + xp; events.push({date, xp, what}); };
  for (const g of D.studylog || []) add(g.date, Math.min(480, Math.max(0, Math.floor(+g.minutes || 0))), 'study');
  for (const a of D.attendance || []) add(a.date, a.status === 'present' ? 20 : a.status === 'absent' ? -10 : 0, 'class');
  for (const l of D.lectures || []){
    if ((l.status || 0) >= 1 && l.studiedAt) add(l.studiedAt, 10, 'studied');
    if ((l.status || 0) >= 2 && l.revisedAt) add(l.revisedAt, 10, 'revised');
    for (const r of l.reviews || []) add(r, 5, 'review');
  }
  for (const e of D.exams || []){
    for (const t of e.todo || []) if (t.done) add(t.doneAt || e.date || dstr(now), 5, 'exam to-do');
    if (graded(e)){ const mx = examMax(e), sc = +e.score; add(e.date || dstr(now), sc >= mx / 2 ? 2 * sc : -2 * mx, sc >= mx / 2 ? 'exam passed' : 'exam failed'); }
  }
  for (const t of D.tasks || []){
    const st = taskStatus(t, now), xp = taskXP(t);
    if (st === 'done') add(dstr(t.doneAt), xp, 'task');
    else if (st === 'late') add(dstr(t.doneAt), Math.round(xp / 3), 'task late');
    else if (st === 'failed' && !t.noPenalty) add(dstr(t.end), -Math.round(xp / 2), 'task failed');
  }
  const raw = events.reduce((s, e) => s + e.xp, 0);
  return {total: Math.max(0, raw), raw, byDay, events};
}

/* ---------- study stats ---------- */
function minutesByDay(log){ const m = {}; for (const g of log) m[g.date] = (m[g.date] || 0) + Math.max(0, +g.minutes || 0); return m; }
function streak(log, today){
  const m = minutesByDay(log); let d = m[today] > 0 ? today : addDays(today, -1), n = 0;
  while (m[d] > 0){ n++; d = addDays(d, -1); }
  return n;
}
const weekStart = s => { const d = new Date(dparse(s)); d.setDate(d.getDate() - d.getDay()); return dstr(d.getTime()); }; // weeks start on Sunday
function priority(course, D, today){
  const log = (D.studylog || []).filter(g => g.course === course.id), mins = log.reduce((s, g) => s + (+g.minutes || 0), 0);
  const att = attendanceOf(course.id, D.attendance || [], D.slots || [], D.settings);
  const owed = Math.max(0, att.absent * 90 - mins);
  const last = log.map(g => g.date).sort().pop();
  const since = last ? daysBetween(last, today) : (D.firstUse ? daysBetween(D.firstUse, today) : 0) + 7;
  const next = (D.exams || []).filter(e => e.course === course.id && !graded(e) && e.date && e.date >= today).sort((a, b) => a.date < b.date ? -1 : 1)[0];
  let boost = 0;
  if (next){ const dt = daysBetween(today, next.date); if (dt <= 30){ const r = readiness(next, (D.lectures || []).filter(l => l.course === course.id)); boost = Math.max(0, 10 - dt) * (1 - (r || 0)); } }
  const marked = att.present + att.absent;
  return (owed / 90) * 3 + (marked ? att.absent / marked * 10 : 0) + Math.min(10, since / 2) + (att.perWeek >= 3 ? 1 : 0) + boost;
}

/* ---------- focus timer (timestamps, so it survives a locked phone or a reload) ---------- */
const MODES = {
  pomo25: {name: 'Pomodoro 25/5', work: 25, brk: 5, rounds: 4},
  pomo50: {name: 'Pomodoro 50/10', work: 50, brk: 10, rounds: 3},
  deep: {name: 'Deep focus 120', work: 120, brk: 0, rounds: 1},
  free: {name: 'Free (stopwatch)', work: 240, brk: 0, rounds: 1, free: true},
  custom: {name: 'Custom', work: 30, brk: 5, rounds: 2}
};
function timerStart(mode, now, opt = {}){
  const m = Object.assign({}, MODES[mode] || MODES.pomo25, opt.custom || {});
  return {mode, work: m.work * 60000, brk: m.brk * 60000, rounds: m.rounds, free: !!m.free, startedAt: now, phase: 'work', phaseStart: now, phaseLen: m.work * 60000, focusMs: 0, round: 1, paused: false, pausedAt: 0, course: opt.course || '', lecture: opt.lecture || '', changes: 0};
}
// steps through every phase that has ended; returns the state (changes counts phase switches, for the bell)
function timerStep(s, now){
  if (!s || s.paused || s.phase === 'done') return s;
  s = Object.assign({}, s);
  while (s.phase !== 'done' && now >= s.phaseStart + s.phaseLen){
    const end = s.phaseStart + s.phaseLen;
    if (s.phase === 'work'){
      s.focusMs += s.phaseLen;
      if (s.round >= s.rounds || s.brk <= 0){ if (s.round >= s.rounds){ s.phase = 'done'; s.endedAt = end; } else { s.round++; s.phaseStart = end; s.phaseLen = s.work; } }
      else { s.phase = 'break'; s.phaseStart = end; s.phaseLen = s.brk; }
    } else { s.round++; s.phase = 'work'; s.phaseStart = end; s.phaseLen = s.work; }
    s.changes++;
  }
  return s;
}
const timerFocus = (s, now) => s.focusMs + (s.phase === 'work' ? Math.max(0, (s.paused ? s.pausedAt : now) - s.phaseStart) : 0);
const timerLeft = (s, now) => s.phase === 'done' ? 0 : Math.max(0, s.phaseStart + s.phaseLen - (s.paused ? s.pausedAt : now));
function timerPause(s, now){ s = timerStep(s, now); if (s.paused || s.phase === 'done') return s; return Object.assign({}, s, {paused: true, pausedAt: now}); }
function timerResume(s, now){ if (!s.paused) return s; const d = now - s.pausedAt; return Object.assign({}, s, {paused: false, pausedAt: 0, phaseStart: s.phaseStart + d}); }
function timerSkipBreak(s, now){ s = timerStep(s, now); if (s.phase !== 'break') return s; return timerStep(Object.assign({}, s, {phaseStart: now - s.phaseLen}), now); }
function timerFinish(s, now){ s = timerStep(s, now); const ms = timerFocus(s, s.phase === 'done' ? s.endedAt : now); return {minutes: Math.floor(ms / 60000), state: Object.assign({}, s, {phase: 'done', focusMs: ms, endedAt: now})}; }

return {DAY, dstr, dparse, addDays, daysBetween, weekStart, DEFAULT_SETTINGS, DIFF, DIFF_NAMES, EXAM_DEF, RANKS, REVIEW_GAPS, MODES,
  need, levelOf, rankOf, intStat, taskXP, taskStatus, lecPower, nextReview, reviewDue, cycleLecture, syllabusProgress,
  examMax, graded, readiness, examWeights, letterOf, standing, attendanceOf, computeXP, minutesByDay, streak, priority,
  timerStart, timerStep, timerFocus, timerLeft, timerPause, timerResume, timerSkipBreak, timerFinish};
});
