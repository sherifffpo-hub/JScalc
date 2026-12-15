// Checks the study engine (js/study-core.js): XP rules, levels and ranks, tasks, spaced review,
// exam readiness and grades, attendance limits, streaks and the timestamp focus timer.
const C = require('../js/study-core.js');
let fail = 0, n = 0;
const eq = (name, got, exp) => { n++; const ok = typeof exp === 'number' ? Math.abs(got - exp) < 1e-6 : JSON.stringify(got) === JSON.stringify(exp); if (!ok){ fail++; console.log('FAIL', name, 'got', JSON.stringify(got), 'expected', JSON.stringify(exp)); } };
const T = '2026-12-15', at = (d, h = 12) => new Date(C.dparse(d) + h * 3600000).getTime(), NOW = at(T);
const xp = D => C.computeXP(Object.assign({studylog: [], attendance: [], lectures: [], exams: [], tasks: []}, D), NOW).total;

// dates
eq('addDays across month', C.addDays('2026-12-30', 3), '2027-01-02');
eq('daysBetween', C.daysBetween('2026-12-01', T), 14);
eq('week starts Sunday', C.weekStart('2026-12-17'), '2026-12-13');

// levels and ranks
eq('need(1)', C.need(1), 80);
eq('need(10)', C.need(10), Math.round(80 * Math.pow(10, 1.35)));
eq('level at 0', C.levelOf(0).level, 1);
eq('level at 79', C.levelOf(79).level, 1);
eq('level at 80', C.levelOf(80).level, 2);
eq('into level', C.levelOf(100).into, 20);
let tot = 0; for (let L = 1; L < 10; L++) tot += C.need(L);
eq('level 10 boundary', C.levelOf(tot).level, 10);
eq('level 9 below boundary', C.levelOf(tot - 1).level, 9);
eq('rank E', C.rankOf(9).rank, 'E');
eq('rank D', C.rankOf(10).rank, 'D');
eq('rank S', C.rankOf(70).rank, 'S');
eq('INT', C.intStat(300), 12);

// XP: study minutes, capped at 480 per entry
eq('study 30 min', xp({studylog: [{date: T, minutes: 30}]}), 30);
eq('study cap 480', xp({studylog: [{date: T, minutes: 900}]}), 480);
// attendance
eq('present +20', xp({attendance: [{date: T, status: 'present'}]}), 20);
eq('absent -10 floored at 0', xp({attendance: [{date: T, status: 'absent'}]}), 0);
eq('absent -10 raw', C.computeXP({attendance: [{date: T, status: 'absent'}]}, NOW).raw, -10);
eq('cancelled 0', xp({attendance: [{date: T, status: 'cancelled'}]}), 0);
// lectures and reviews
eq('studied + revised + 2 reviews', xp({lectures: [{status: 2, studiedAt: T, revisedAt: T, reviews: [T, T]}]}), 30);
// exams: pass +2*score, fail -2*max; exam to-dos +5
eq('exam passed', xp({exams: [{kind: 'mid', max: 20, score: 15, date: T}]}), 30);
eq('exam failed', C.computeXP({exams: [{kind: 'mid', max: 20, score: 9, date: T}]}, NOW).raw, -40);
eq('exam pass at half', xp({exams: [{kind: 'mid', max: 20, score: 10, date: T}]}), 20);
eq('exam to-do', xp({exams: [{kind: 'final', todo: [{t: 'a', done: true, doneAt: T}, {t: 'b', done: false}]}]}), 5);
// tasks: on time full, late a third, missed minus half unless no penalty
const end = at(T, 20);
eq('task easy on time', xp({tasks: [{difficulty: 'easy', end, done: true, doneAt: at(T, 10)}]}), 15);
eq('task medium default', xp({tasks: [{end, done: true, doneAt: at(T, 10)}]}), 30);
eq('task hard on time', xp({tasks: [{difficulty: 'hard', end, done: true, doneAt: at(T, 10)}]}), 60);
eq('task hard late', xp({tasks: [{difficulty: 'hard', end: at('2026-12-14', 20), done: true, doneAt: at(T, 10)}]}), 20);
eq('task missed', C.computeXP({tasks: [{difficulty: 'hard', end: at('2026-12-14', 20), done: false}]}, NOW).raw, -30);
eq('task missed no penalty', C.computeXP({tasks: [{difficulty: 'hard', end: at('2026-12-14', 20), done: false, noPenalty: true}]}, NOW).raw, 0);
eq('task explicit xp wins', C.taskXP({difficulty: 'hard', xp: 7}), 7);
eq('status upcoming', C.taskStatus({start: at(T, 18), end}, NOW), 'upcoming');
eq('status open', C.taskStatus({end}, NOW), 'open');
eq('status failed', C.taskStatus({end: at(T, 8)}, NOW), 'failed');
eq('status 1 min grace', C.taskStatus({end, done: true, doneAt: end + 30000}, NOW), 'done');
// totals and days
const big = C.computeXP({studylog: [{date: T, minutes: 60}, {date: '2026-12-14', minutes: 40}], attendance: [{date: T, status: 'present'}], tasks: []}, NOW);
eq('total', big.total, 120);
eq('byDay', big.byDay, {[T]: 80, '2026-12-14': 40});

// spaced review +1, +3, +7 days
let L = C.cycleLecture({n: 1, status: 0}, '2026-12-10');
eq('cycle -> studied', [L.status, L.studiedAt], [1, '2026-12-10']);
eq('first review +1', C.nextReview(L), {k: 0, date: '2026-12-11'});
eq('review due', C.reviewDue(L, T), true);
L.reviews = ['2026-12-11']; eq('second review +3', C.nextReview(L).date, '2026-12-13');
L.reviews.push('2026-12-13'); eq('third review +7', C.nextReview(L).date, '2026-12-17');
eq('third not due yet', C.reviewDue(L, T), false);
L.reviews.push('2026-12-17'); eq('no more reviews', C.nextReview(L), null);
L = C.cycleLecture(L, T); eq('cycle -> revised', [L.status, L.revisedAt], [2, T]);
L = C.cycleLecture(L, T); eq('cycle -> reset', [L.status, L.studiedAt, L.reviews], [0, null, []]);
eq('syllabus', C.syllabusProgress([{status: 0}, {status: 1}, {status: 2}, {status: 2}]), (0 + 0.6 + 1 + 1) / 4);
eq('syllabus empty', C.syllabusProgress([]), null);

// readiness and the exam boss
const lecs = [{id: 'a', course: 'm', status: 2}, {id: 'b', course: 'm', status: 0}];
eq('readiness lectures only', C.readiness({course: 'm'}, lecs), 0.5);
eq('readiness with to-do', C.readiness({course: 'm', todo: [{done: true}, {done: false}]}, lecs), 0.75 * 0.5 + 0.25 * 0.5);
eq('readiness chosen lectures', C.readiness({course: 'm', lectures: ['a']}, lecs), 1);

// grades: midterm 15/20 at 25 %, coursework 35 %, final 40 %
const cs = {cwWeight: 35, target: 'A'};
const ex = [{id: 'mid', kind: 'mid', max: 20, weight: 25, score: 15}, {id: 'fin', kind: 'final', max: 40, weight: 40, score: ''}, {id: 'q1', kind: 'cw', max: 10, score: 8}, {id: 'q2', kind: 'cw', max: 10, score: ''}];
const W = C.examWeights(ex, cs);
eq('cw items share 35', [W.get('q1'), W.get('q2')], [17.5, 17.5]);
const sd = C.standing(ex, cs);
eq('graded weight', sd.gradedWeight, 42.5);
eq('standing pct', sd.pct, (0.75 * 25 + 0.8 * 17.5) / 42.5 * 100);
eq('letter', sd.letter, C.letterOf(sd.pct, C.DEFAULT_SETTINGS.scale));
// need in final for A (90): ungraded q2 is assumed at the current pace
const pace = sd.pct, needF = (90 - (sd.earned + 17.5 * pace / 100)) / 40 * 100;
eq('need in final', sd.needFinal, needF);
eq('letter scale', [C.letterOf(95, C.DEFAULT_SETTINGS.scale), C.letterOf(72, C.DEFAULT_SETTINGS.scale), C.letterOf(10, C.DEFAULT_SETTINGS.scale)], ['A', 'B-', 'F']);

// attendance: allowed = floor(perWeek * 14 * limit / 100)
const slots = [{course: 'm'}, {course: 'm'}, {course: 'p'}];
const att = [{course: 'm', status: 'present'}, {course: 'm', status: 'absent'}, {course: 'm', status: 'cancelled'}];
const A = C.attendanceOf('m', att, slots, {absenceLimit: 25});
eq('attendance pct (cancelled ignored)', A.pct, 50);
eq('allowed absences', A.allowed, 7);
eq('not near yet', A.near, false);
eq('near the limit', C.attendanceOf('m', Array(6).fill({course: 'm', status: 'absent'}), slots, {absenceLimit: 25}).near, true);

// streak
eq('streak', C.streak([{date: T, minutes: 5}, {date: '2026-12-14', minutes: 5}, {date: '2026-12-12', minutes: 5}], T), 2);
eq('streak kept until tonight', C.streak([{date: '2026-12-14', minutes: 5}, {date: '2026-12-13', minutes: 5}], T), 2);
eq('streak broken', C.streak([{date: '2026-12-13', minutes: 5}], T), 0);

// priority: an exam soon and no study ranks a course first
const D = {studylog: [{course: 'p', date: T, minutes: 60}], attendance: [], slots: [], lectures: [], exams: [{course: 'm', kind: 'mid', date: '2026-12-17', score: ''}], settings: C.DEFAULT_SETTINGS, firstUse: '2026-12-01'};
eq('priority order', C.priority({id: 'm'}, D, T) > C.priority({id: 'p'}, D, T), true);

// focus timer from timestamps: Pomodoro 25/5 x4
const m = 60000; let s = C.timerStart('pomo25', 0);
eq('starts in work', [s.phase, s.phaseLen], ['work', 25 * m]);
s = C.timerStep(s, 26 * m); eq('break after 25', [s.phase, s.round, s.changes], ['break', 1, 1]);
eq('focus counts only work', C.timerFocus(s, 26 * m), 25 * m);
s = C.timerStep(s, 31 * m); eq('round 2', [s.phase, s.round], ['work', 2]);
eq('focus in round 2', C.timerFocus(s, 33 * m), 28 * m);
s = C.timerPause(s, 33 * m);
eq('paused keeps time', C.timerFocus(s, 60 * m), 28 * m);
s = C.timerResume(s, 60 * m); eq('resume shifts the phase', C.timerFocus(s, 61 * m), 29 * m);
eq('left after resume', C.timerLeft(s, 61 * m), 21 * m);
s = C.timerStep(s, 500 * m); eq('done after 4 rounds', [s.phase, s.focusMs], ['done', 100 * m]);
eq('finish minutes', C.timerFinish(s, 600 * m).minutes, 100);
s = C.timerStep(C.timerStart('pomo25', 0), 26 * m); s = C.timerSkipBreak(s, 27 * m);
eq('skip break', [s.phase, s.round, s.phaseStart], ['work', 2, 27 * m]);
eq('early finish', C.timerFinish(C.timerStart('pomo50', 0), 12.5 * m).minutes, 12);
eq('under a minute', C.timerFinish(C.timerStart('free', 0), 40000).minutes, 0);
eq('free stops at 4 h', C.timerStep(C.timerStart('free', 0), 300 * m).phase, 'done');
eq('free counts 4 h', C.timerFinish(C.timerStart('free', 0), 300 * m).minutes, 240);
eq('deep 120', C.timerStart('deep', 0).phaseLen, 120 * m);
s = C.timerStart('custom', 0, {custom: {work: 10, brk: 0, rounds: 3}});
eq('custom no break rounds', C.timerFinish(s, 25 * m).minutes, 25);
eq('custom done', C.timerStep(s, 31 * m).phase, 'done');

console.log(fail ? `${n - fail}/${n} study-engine checks passed` : `${n}/${n} study-engine checks passed`);
process.exit(fail ? 1 : 0);
