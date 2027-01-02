/* Coding: the languages, what may be stored and sent, and the talk with the compiler service. No DOM; also loads in Node.
   Python, JavaScript, web pages, C and C++ run on the device, inside js/codebox.js (C and C++ through js/codecc.js). Java and C# are compiled and run by
   Compiler Explorer (godbolt.org), which keeps every program in its own closed container; C and C++ can be sent there too.
   EC.coderun = {LANGS, LIMIT, cleanState, cleanName, fresh, request, answer, places, secrets, gate, page, readsInput} */
(function(root){
'use strict';
const LANGS = {
  python: {name: 'Python', ed: 'py', main: 'main.py', ext: ['py'], data: ['txt', 'csv', 'json'], where: 'device', note: 'Python 3.13, with numpy, scipy, sympy, pandas and matplotlib'},
  js: {name: 'JavaScript', ed: 'js', main: 'main.js', ext: ['js'], data: ['txt', 'csv', 'json'], where: 'device', note: 'console.log, prompt, require("./file.js")'},
  web: {name: 'Web', ed: 'html', main: 'index.html', ext: ['html', 'css', 'js'], data: ['json', 'txt'], where: 'device', note: 'HTML, CSS and JavaScript, shown as a page'},
  c: {name: 'C', ed: 'cpp', main: 'main.c', ext: ['c', 'h'], data: ['txt', 'csv', 'dat'], where: 'device', ids: ['cg152', 'cg162', 'cg142'], args: '-std=c17 -O1 -Wall -lm', note: 'C17'},
  cpp: {name: 'C++', ed: 'cpp', main: 'main.cpp', ext: ['cpp', 'h', 'hpp', 'c'], data: ['txt', 'csv', 'dat'], where: 'device', ids: ['g152', 'g162', 'g142'], args: '-std=c++20 -O1 -Wall', note: 'C++20'},
  java: {name: 'Java', ed: 'java', main: 'Main.java', ext: ['java'], data: [], where: 'cloud', ids: ['java2502', 'java2102', 'java2700'], args: '', note: 'Java 25'},
  cs: {name: 'C#', ed: 'cs', main: 'Program.cs', ext: ['cs'], data: [], where: 'cloud', ids: ['dotnet100csharpcoreclr', 'dotnet90csharpcoreclr', 'dotnet80csharpcoreclr'], args: '', note: '.NET 10'}
};
const EDITOR = {py: 'py', js: 'js', html: 'html', css: 'css', c: 'cpp', h: 'cpp', hpp: 'cpp', cpp: 'cpp', java: 'java', cs: 'cs', txt: 'txt', csv: 'txt', dat: 'txt', json: 'js'};
const LIMIT = {file: 200000, files: 40, projects: 60, send: 100000, input: 20000, output: 200000, reply: 3000000, gap: 1500, perMinute: 20, seconds: 120};
const HOST = 'https://godbolt.org';
const ext = n => (/\.([A-Za-z]+)$/.exec(n) || ['', ''])[1].toLowerCase();

/* a file name is letters, digits, _ and -, with an ending this language knows; anything else is refused, so a name can never be a path or markup */
function cleanName(name, lang){
  let n = String(name || '').trim(); const L = LANGS[lang]; if (!L) return null; if (!/\./.test(n)) n += '.' + L.ext[0];
  return /^[A-Za-z_][\w-]{0,39}\.[A-Za-z]{1,5}$/.test(n) && L.ext.concat(L.data).includes(ext(n)) && !/^(con|prn|aux|nul|com\d|lpt\d)\./i.test(n) ? n : null;
}
const okId = s => typeof s === 'string' && /^[a-z0-9]{4,24}$/.test(s), plain = (s, n) => String(s).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n);
let seq = 0;
const newId = () => 'p' + Date.now().toString(36) + (seq++ % 1296).toString(36).padStart(2, '0');
/* what comes from storage, a backup or a file is rebuilt field by field; what does not fit is dropped */
function cleanProject(p){
  if (!p || typeof p !== 'object' || !Object.prototype.hasOwnProperty.call(LANGS, p.lang) || !p.files || typeof p.files !== 'object') return null; const files = {}; let n = 0;
  for (const [k, t] of Object.entries(p.files)){ if (typeof t !== 'string' || n >= LIMIT.files) continue; const c = cleanName(k, p.lang); if (c && c === k){ files[c] = t.slice(0, LIMIT.file); n++; } }
  const main = LANGS[p.lang].main; if (files[main] === undefined) files[main] = '';
  return {id: okId(p.id) ? p.id : newId(), lang: p.lang, name: plain(p.name || 'Untitled', 40) || 'Untitled', files, open: files[p.open] !== undefined ? p.open : main, stdin: typeof p.stdin === 'string' ? p.stdin.slice(0, LIMIT.input) : '', at: Number.isFinite(p.at) ? p.at : 0};
}
function cleanState(s){
  const o = {lang: 'python', P: [], last: {}, cloud: false, cc: 'device'}; if (!s || typeof s !== 'object') return o; const seen = new Set();
  for (const p of Array.isArray(s.P) ? s.P.slice(0, LIMIT.projects) : []){ const c = cleanProject(p); if (c){ if (seen.has(c.id)) c.id = newId(); seen.add(c.id); o.P.push(c); } }
  if (Object.prototype.hasOwnProperty.call(LANGS, s.lang)) o.lang = s.lang; for (const l in LANGS) if (s.last && seen.has(s.last[l]) && o.P.some(p => p.id === s.last[l] && p.lang === l)) o.last[l] = s.last[l]; o.cloud = s.cloud === true; if (s.cc === 'cloud') o.cc = 'cloud'; if (s.hard > 0) o.hard = Math.min(9, Math.round(+s.hard)) || 0; return o;
}
const fresh = (lang, name, files, stdin) => ({id: newId(), lang, name: plain(name, 40) || 'Untitled', files: Object.assign({}, files), open: LANGS[lang].main, stdin: stdin || '', at: Date.now()});

/* ---------- the program that is sent ---------- */
/* Java and C# get all their files in one: the imports of every file go in front on the first line, so line numbers stay.
   map = [{file, from}] gives the file of each line back. */
const IMPORT = {java: /^[ \t]*import\s+(?:static\s+)?[\w.*]+\s*;[ \t]*$/gm, cs: /^[ \t]*(?:global\s+)?using\s+(?:static\s+)?[\w.]+\s*;[ \t]*$/gm};
function join(lang, files, main){
  const names = [main, ...Object.keys(files).filter(n => n !== main && LANGS[lang].ext.includes(ext(n))).sort()], up = [], map = []; let out = '', line = 1;
  names.forEach((n, i) => { let t = files[n].replace(/\r\n?/g, '\n');
    if (lang === 'java') t = t.replace(/^[ \t]*package\s+[\w.]+\s*;/gm, m => ' '.repeat(m.length)).replace(/^([ \t]*(?:(?:abstract|final|sealed|strictfp)\s+)*)public(?=\s+(?:(?:abstract|final|sealed|strictfp)\s+)*(?:class|interface|enum|record)\b)/gm, '$1      ');
    if (i) t = t.replace(IMPORT[lang], m => { up.push(m.trim()); return ''; });
    if (!/\n$/.test(t)) t += '\n'; map.push({file: n, from: line}); line += t.split('\n').length - 1; out += t; });
  return {source: (up.length ? [...new Set(up)].join(' ') + ' ' : '') + out, map, shift: up.length ? [...new Set(up)].join(' ').length + 1 : 0};
}
/* Headers that only exist on Windows, which the service (Linux) does not have. Ours are sent along when a program asks for them.
   Keys come from the Input box; the screen, colours and Sleep do nothing, because the output is shown when the program has ended. */
const OWN = {
  'conio.h': `#ifndef EC_CONIO
#define EC_CONIO
#include <stdio.h>
#include <stdlib.h>
#ifdef __cplusplus
#define EC_FN inline
#else
#define EC_FN static inline
#endif
EC_FN void ec_nokey(void) { static int n = 0; if (++n > 1000) { fflush(stdout); fputs("The program waits for a key, but the Input box has no more.\\n", stderr); exit(1); } }
/* the line end left by the last cin or scanf is not a key; an empty line is Enter (13) */
EC_FN int getch(void) { int c = getchar(); if (c == '\\n') { c = getchar(); if (c == '\\n') return 13; } if (c == EOF) ec_nokey(); return c; }
EC_FN int getche(void) { int c = getch(); if (c != EOF) putchar(c == 13 ? '\\n' : c); return c; }
EC_FN int kbhit(void) { int c = getchar(); if (c == EOF) { ec_nokey(); return 0; } ungetc(c, stdin); return 1; }
EC_FN int putch(int c) { return putchar(c); }
EC_FN int cputs(const char *s) { return fputs(s, stdout); }
EC_FN void clrscr(void) {}
EC_FN void clreol(void) {}
EC_FN void gotoxy(int x, int y) { (void)x; (void)y; }
EC_FN void textcolor(int c) { (void)c; }
EC_FN void textbackground(int c) { (void)c; }
#define _getch getch
#define _getche getche
#define _kbhit kbhit
#define _putch putch
#define _cputs cputs
#endif
`,
  'windows.h': `#ifndef EC_WINDOWS
#define EC_WINDOWS
#ifdef __cplusplus
#define EC_WF inline
#else
#define EC_WF static inline
#endif
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
typedef unsigned int DWORD; typedef unsigned short WORD; typedef unsigned char BYTE; typedef int BOOL; typedef void *HANDLE; typedef void *HWND; typedef unsigned int UINT; typedef short SHORT; typedef int LONG; typedef char CHAR; typedef char TCHAR; typedef const char *LPCSTR; typedef const char *LPCTSTR; typedef DWORD *LPDWORD;
typedef struct { SHORT X, Y; } COORD;
typedef struct { SHORT Left, Top, Right, Bottom; } SMALL_RECT;
typedef struct { LONG left, top, right, bottom; } RECT;
typedef struct { DWORD dwSize; BOOL bVisible; } CONSOLE_CURSOR_INFO;
typedef struct { COORD dwSize; COORD dwCursorPosition; WORD wAttributes; SMALL_RECT srWindow; COORD dwMaximumWindowSize; } CONSOLE_SCREEN_BUFFER_INFO;
#define WINAPI
#define TEXT(s) s
#define INVALID_HANDLE_VALUE ((HANDLE)-1)
#define ENABLE_ECHO_INPUT 4
#define ENABLE_LINE_INPUT 2
#define ENABLE_PROCESSED_INPUT 1
#define ENABLE_VIRTUAL_TERMINAL_PROCESSING 4
#define SW_HIDE 0
#define SW_SHOW 5
#define SW_MAXIMIZE 3
#define MB_OK 0
#define VK_BACK 8
#define VK_TAB 9
#define VK_RETURN 13
#define VK_SHIFT 16
#define VK_CONTROL 17
#define VK_ESCAPE 27
#define VK_SPACE 32
#define VK_LEFT 37
#define VK_UP 38
#define VK_RIGHT 39
#define VK_DOWN 40
#ifndef TRUE
#define TRUE 1
#define FALSE 0
#endif
#define STD_INPUT_HANDLE ((DWORD)-10)
#define STD_OUTPUT_HANDLE ((DWORD)-11)
#define FOREGROUND_BLUE 1
#define FOREGROUND_GREEN 2
#define FOREGROUND_RED 4
#define FOREGROUND_INTENSITY 8
#define BACKGROUND_BLUE 16
#define BACKGROUND_GREEN 32
#define BACKGROUND_RED 64
#define BACKGROUND_INTENSITY 128
EC_WF void Sleep(DWORD ms) { (void)ms; }
EC_WF BOOL Beep(DWORD f, DWORD ms) { (void)f; (void)ms; return TRUE; }
EC_WF HANDLE GetStdHandle(DWORD n) { (void)n; return (HANDLE)0; }
EC_WF BOOL SetConsoleTextAttribute(HANDLE h, WORD a) { (void)h; (void)a; return TRUE; }
EC_WF BOOL SetConsoleCursorPosition(HANDLE h, COORD c) { (void)h; (void)c; return TRUE; }
EC_WF BOOL SetConsoleCursorInfo(HANDLE h, const CONSOLE_CURSOR_INFO *c) { (void)h; (void)c; return TRUE; }
EC_WF BOOL GetConsoleCursorInfo(HANDLE h, CONSOLE_CURSOR_INFO *c) { (void)h; c->dwSize = 25; c->bVisible = TRUE; return TRUE; }
EC_WF BOOL GetConsoleScreenBufferInfo(HANDLE h, CONSOLE_SCREEN_BUFFER_INFO *b) { (void)h; memset(b, 0, sizeof *b); b->dwSize.X = b->dwMaximumWindowSize.X = 80; b->dwSize.Y = b->dwMaximumWindowSize.Y = 25; b->wAttributes = 7; b->srWindow.Right = 79; b->srWindow.Bottom = 24; return TRUE; }
EC_WF BOOL SetConsoleScreenBufferSize(HANDLE h, COORD c) { (void)h; (void)c; return TRUE; }
EC_WF BOOL SetConsoleWindowInfo(HANDLE h, BOOL a, const SMALL_RECT *r) { (void)h; (void)a; (void)r; return TRUE; }
EC_WF BOOL FillConsoleOutputCharacter(HANDLE h, char c, DWORD n, COORD p, DWORD *w) { (void)h; (void)c; (void)p; if (w) *w = n; return TRUE; }
EC_WF BOOL FillConsoleOutputAttribute(HANDLE h, WORD a, DWORD n, COORD p, DWORD *w) { (void)h; (void)a; (void)p; if (w) *w = n; return TRUE; }
EC_WF BOOL SetConsoleTitle(const char *s) { (void)s; return TRUE; }
EC_WF BOOL GetConsoleMode(HANDLE h, DWORD *m) { (void)h; *m = 7; return TRUE; }
EC_WF BOOL SetConsoleMode(HANDLE h, DWORD m) { (void)h; (void)m; return TRUE; }
EC_WF HWND GetConsoleWindow(void) { return (HWND)0; }
EC_WF BOOL ShowWindow(HWND w, int n) { (void)w; (void)n; return TRUE; }
EC_WF BOOL GetWindowRect(HWND w, RECT *r) { (void)w; memset(r, 0, sizeof *r); return TRUE; }
EC_WF BOOL MoveWindow(HWND w, int x, int y, int a, int b, BOOL c) { (void)w; (void)x; (void)y; (void)a; (void)b; (void)c; return TRUE; }
EC_WF SHORT GetAsyncKeyState(int k) { (void)k; return 0; }
EC_WF SHORT GetKeyState(int k) { (void)k; return 0; }
EC_WF DWORD GetTickCount(void) { return (DWORD)(clock() * 1000.0 / CLOCKS_PER_SEC); }
EC_WF int MessageBox(HWND w, const char *t, const char *c, UINT n) { (void)w; (void)n; printf("[%s] %s\\n", c ? c : "", t ? t : ""); return 1; }
EC_WF void ExitProcess(UINT n) { exit((int)n); }
#define FillConsoleOutputCharacterA FillConsoleOutputCharacter
#define SetConsoleTitleA SetConsoleTitle
#define MessageBoxA MessageBox
EC_WF BOOL SetConsoleOutputCP(UINT n) { (void)n; return TRUE; }
EC_WF BOOL SetConsoleCP(UINT n) { (void)n; return TRUE; }
#endif
`, 'stdafx.h': '#include <stdio.h>\n', 'pch.h': '#include <stdio.h>\n'};
/* the headers of OWN a program includes, written as it writes them, without those it has a file for */
function own(files){
  const out = {}; for (const t of Object.values(files)) for (const m of String(t).matchAll(/^[ \t]*#[ \t]*include[ \t]*[<"]([\w.]+)[>"]/gm)){ const k = m[1].toLowerCase(); if (Object.prototype.hasOwnProperty.call(OWN, k) && files[m[1]] === undefined) out[m[1]] = OWN[k]; }
  return out;
}
/* Java and C# there cannot wait for an answer. A small class goes along that stands between the program and its input: when there is no more, the program
   ends with a mark, the person is asked, and it is run again with one answer more. The random numbers are the same each time. */
const ASK = '\u0001ASK\u0001', KEY = '\u0001KEY\u0001';
const LIVE = {
  java: S => `class ECIn extends java.io.InputStream { static final long S = ${S}L; static final java.util.Random R = new java.util.Random(S); static boolean end = false; final java.io.InputStream in; ECIn(java.io.InputStream i) { in = i; } static void on() { System.setIn(new ECIn(System.in)); } static void ask() { System.out.flush(); System.err.flush(); System.out.print((char) 1 + "ASK" + (char) 1); System.out.flush(); Runtime.getRuntime().halt(0); } public int read() throws java.io.IOException { if (end) return -1; int c = in.read(); if (c == 4) { end = true; return -1; } if (c < 0) ask(); return c; } public int read(byte[] b, int o, int n) throws java.io.IOException { if (n == 0) return 0; int c = read(); if (c < 0) return -1; int k = 0; b[o + k++] = (byte) c; while (k < n && c != 10 && in.available() > 0) { c = read(); if (c < 0) break; b[o + k++] = (byte) c; } return k; } public int available() throws java.io.IOException { return in.available(); } }\n`,
  cs: S => `#nullable disable\n#pragma warning disable\nclass ECIn : System.IO.TextReader { public const int S = ${S}; public static System.Random R = new System.Random(S); System.IO.TextReader i; static System.IO.TextReader I; bool end; ECIn(System.IO.TextReader x) { i = x; } public static void On() { I = System.Console.In; System.Console.SetIn(new ECIn(I)); } static void Ask(string k) { System.Console.Error.Flush(); System.Console.Out.Write("\\u0001" + k + "\\u0001"); System.Console.Out.Flush(); System.Environment.Exit(0); } public override int Peek() { int c = i.Peek(); if (c < 0 && !end) Ask("ASK"); return c == 4 ? -1 : c; } public override int Read() { if (end) return -1; int c = i.Read(); if (c == 4) { end = true; return -1; } if (c < 0) Ask("ASK"); return c; } public override string ReadLine() { if (end) return null; string s = i.ReadLine(); if (s == null) Ask("ASK"); if (s == "\\u0004") { end = true; return null; } return s; } public static System.ConsoleKeyInfo Key(bool hide = false) { string s = I.ReadLine(); if (s == null) Ask("KEY"); if (s.Length > 0 && s[0] == 2) s = s.Substring(1); char c = s.Length == 1 ? s[0] : (char) 0; int k = 0; if (s.Length == 1) k = char.IsLetterOrDigit(c) ? char.ToUpperInvariant(c) : c == ' ' ? 32 : 0; else switch (s) { case "": case "Enter": k = 13; c = (char) 13; break; case "Escape": k = 27; c = (char) 27; break; case "Backspace": k = 8; c = (char) 8; break; case "Tab": k = 9; c = (char) 9; break; case "ArrowLeft": k = 37; break; case "ArrowUp": k = 38; break; case "ArrowRight": k = 39; break; case "ArrowDown": k = 40; break; case "Delete": k = 46; break; } if (!hide && c >= ' ') System.Console.Write(c); return new System.ConsoleKeyInfo(c, (System.ConsoleKey) k, false, false, false); } public static void Clear() { System.Console.Write("\\u001b[H\\u001b[2J"); } public static void At(int x, int y) { System.Console.Write("\\u001b[" + (y + 1) + ";" + (x + 1) + "H"); } }\n`
};
function live(lang, s, seed){
  if (lang === 'java'){ let k = 0; s = s.replace(/\bvoid\s+main\s*\([^)]*\)[^{};]*\{/, m => { k = 1; return m + ' ECIn.on();'; }); if (!k) return null; return s.replace(/\bnew\s+(?:java\.util\.)?Random\s*\(\s*\)/g, 'new java.util.Random(ECIn.S)').replace(/\bMath\.random\s*\(\s*\)/g, 'ECIn.R.nextDouble()') + LIVE.java(seed); }
  let k = 0; s = s.replace(/\bstatic\s+(?:async\s+)?[\w.<>]+\s+Main\s*\([^)]*\)\s*\{/, m => { k = 1; return m + ' ECIn.On();'; }); if (!k){ if (/\bMain\s*\(/.test(s)) return null; const m = /^(?:\s|\/\/[^\n]*\n|(?:global\s+)?using\s+(?:static\s+)?[\w.=\s]+;)*/.exec(s)[0].replace(/\s+$/, ''); s = m + ' ECIn.On();' + s.slice(m.length); }
  return s.replace(/\b(?:System\.)?Console\.ReadKey\s*\(/g, 'ECIn.Key(').replace(/\b(?:System\.)?Console\.Clear\s*\(/g, 'ECIn.Clear(').replace(/\b(?:System\.)?Console\.SetCursorPosition\s*\(/g, 'ECIn.At(').replace(/\bnew\s+(?:System\.)?Random\s*\(\s*\)/g, 'new System.Random(ECIn.S)').replace(/\bRandom\.Shared\b/g, 'ECIn.R') + LIVE.cs(seed);
}
function request(p, stdin, seed){
  const L = LANGS[p.lang]; if (!L || !L.ids) throw new Error('This language runs on the device'); const F = p.files; let source, map, shift = 0, files = [], args = L.args;
  if (p.lang === 'c' || p.lang === 'cpp'){
    const cc = typeof module !== 'undefined' && module.exports ? require('./codecc.js') : root.EC && root.EC.codecc; source = F[L.main].replace(/\r\n?/g, '\n'); if (cc) source = cc.tidy(source); if (!/\n$/.test(source)) source += '\n'; { const h = cc && p.lang === 'cpp' ? cc.intro(source) : ''; map = [{file: L.main, from: 1 + h.split('\n').length - 1}]; source = h + source; }
    /* void main(), which Visual C++ takes: "int " is as long, so places stay; -fpermissive lets it end with return; */
    source = source.replace(/^([ \t]*)void(?=\s+main\s*\()/m, (m, a) => { args += p.lang === 'cpp' ? ' -fpermissive' : ' -fpermissive -Wno-return-type'; return a + 'int '; }); const more = Object.keys(F).filter(n => n !== L.main).sort();
    files = more.map(n => ({filename: n, contents: F[n]})); more.filter(n => ext(n) === p.lang).forEach(n => { source += `#include "${n}"\n`; });
  } else { ({source, map, shift} = join(p.lang, F, L.main)); if (seed){ const s = live(p.lang, source, seed); if (s) source = s; } }
  const size = source.length + files.reduce((s, f) => s + f.contents.length, 0); if (size > LIMIT.send) throw new Error(`The program is too long to send: ${Math.round(size / 1000)} KB. The limit is ${LIMIT.send / 1000} KB`);
  const inp = String(stdin || ''); if (inp.length > LIMIT.input) throw new Error(`The input is too long. The limit is ${LIMIT.input / 1000} KB`);
  if (L.ed === 'cpp'){ const add = Object.entries(own(F)); if (add.length){ files = files.concat(add.map(([filename, contents]) => ({filename, contents}))); args += ' -I.'; } }
  return {map, shift, vmain: args.includes('-fpermissive'), urls: L.ids.map(i => `${HOST}/api/compiler/${i}/compile`), body: {source, options: {userArguments: args, executeParameters: {args: [], stdin: inp && !/\n$/.test(inp) ? inp + '\n' : inp}, compilerOptions: {executorRequest: true, skipAsm: true}, filters: {execute: true}, tools: [], libraries: []}, files, allowStoreCodeDebug: false}};
}

/* ---------- the reply ---------- */
const bare = s => String(s).replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/\u001b/g, '');
const back = (q, n) => { let r = q.map[0]; for (const m of q.map) if (m.from <= n) r = m; return {file: r.file, line: n - r.from + 1, first: n === 1}; };
/* the compiler calls the main file <source> or example.x; those become the names of the project */
function rename(s, q){
  return s.replace(/(?:\/[\w.-]+\/)*(?:<source>|example\.(?:cpp|java|cs|c))(?::line (\d+)|:(\d+)|\((\d+),(\d+)\))?/g, (m, a, b, c, d) => { const n = +(a || b || c); if (!n) return q.map[0].file; const w = back(q, n); return `${w.file}:${w.line}${d ? ':' + d : ''}`; }).replace(/(?:\/[\w.-]+)+\/([\w-]+\.(?:cpp|hpp|h|c)):(\d+)/g, '$1:$2');
}
const text = L => (Array.isArray(L) ? L : []).map(x => bare(x && x.text !== undefined ? x.text : '')).join('\n');
/* errors as places: [{file, line, col, msg, warn}] */
function places(s){
  const out = [], seen = new Set();
  for (const l of s.split('\n')){ const m = /^([\w-]+\.[a-z]+):(\d+)(?::(\d+))?:?\s*(?:fatal )?(error|warning)\s*:?\s*(.+)$/i.exec(l.trim()); if (!m) continue; const k = `${m[1]}:${m[2]}:${m[5]}`; if (seen.has(k)) continue; seen.add(k); out.push({file: m[1], line: +m[2], col: +(m[3] || 0), msg: m[5].replace(/^(CS\d+): /, '').replace(/\s*\[-W[\w=+-]+\]$/, ''), warn: /warning/i.test(m[4])}); }
  return out;
}
function answer(j, q){
  if (!j || typeof j !== 'object') throw new Error('The compiler service sent an answer that cannot be read'); const b = j.buildResult || {}, build = rename([text(b.stderr), text(b.stdout)].filter(x => x.trim()).join('\n'), q), ran = j.didExecute === true, list = places(build).filter(e => !(q.vmain && e.warn && /return.*no value/.test(e.msg)));
  if (q.shift) list.forEach(e => { if (e.file === q.map[0].file && e.line === 1 && e.col > q.shift) e.col -= q.shift; });
  let err = ran ? rename(text(j.stderr), q) : ''; const timed = j.timedOut === true || /Killed - (?:execution timed out|processing time exceeded)/.test(err); if (timed) err = err.replace(/^.*(?:Killed - |Program terminated with signal).*$/gm, '');
  err = err.replace(/^Program terminated with signal:? ?(SIG\w+)?.*$/gm, (m, s) => s === 'SIGSEGV' ? 'The program crashed: it used memory that is not its own (segmentation fault).' : s === 'SIGFPE' ? 'The program crashed: a whole number was divided by zero.' : s === 'SIGABRT' ? 'The program stopped itself (abort).' : 'The program was stopped by the service.');
  return {built: ran || b.code === 0, ran, build: ran && !list.length ? '' : build.replace(/\/app\//g, '').trim().slice(0, 8000), list, out: ran ? (Array.isArray(j.stdout) ? j.stdout : []).map(x => String(x && x.text !== undefined ? x.text : '')).join('\n') : '', err: err.trim(), code: ran ? j.code : null, timed, cut: j.truncated === true, ms: ran ? +(j.processExecutionResultTime || j.execTime) || 0 : 0};
}

/* ---------- before sending ---------- */
/* things that look like real keys or passwords, so they are not sent by accident: ['main.py:3 …'] */
const SECRET = [[/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, 'an AWS key'], [/\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_\w{30,}/, 'a GitHub token'], [/\bsk-[A-Za-z0-9_-]{20,}\b/, 'an API key'], [/\bAIza[\w-]{30,}/, 'a Google API key'], [/\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/, 'an access token'], [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'], [/\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s:@/]+:[^\s@]+@/, 'a database password'], [/\b(?:password|passwd|secret|api_?key|token)\w*\s*=\s*["'][^"'\s]{8,}["']/i, 'a password or key']];
function secrets(files){ const out = []; for (const [n, t] of Object.entries(files)) String(t).split('\n').forEach((l, i) => { const h = SECRET.find(s => s[0].test(l)); if (h && out.length < 5) out.push(`${n}:${i + 1} looks like ${h[1]}`); }); return out; }
/* one run at a time, a pause between runs and a limit a minute: 0 = go, otherwise the seconds to wait */
function gate(times, now){ const T = times.filter(t => now - t < 60000 && t <= now), last = T[T.length - 1]; if (last !== undefined && now - last < LIMIT.gap) return Math.ceil((LIMIT.gap - (now - last)) / 1000); return T.length >= LIMIT.perMinute ? Math.ceil((60000 - (now - T[T.length - LIMIT.perMinute])) / 1000) : 0; }
const READS = {c: /\b(?:scanf|getchar|fgets|gets|getline)\s*\(|[=(]\s*_?getche?\s*\(/, cpp: /\bcin\b|[=(]\s*_?getche?\s*\(|\b(?:scanf|getchar|fgets)\s*\(/, java: /System\.in\b/, cs: /Console\.Read/};
const readsInput = p => !!READS[p.lang] && Object.values(p.files).some(t => READS[p.lang].test(t.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '')));

/* ---------- files that are brought in ---------- */
/* the file in which the program starts, or null */
const MAIN = {c: /\b(?:int|void|auto|signed)\s+main\s*\(/, cpp: /\b(?:int|void|auto|signed)\s+main\s*\(/, java: /\bvoid\s+main\s*\(/, cs: /\bMain\s*\(/, python: /^if\s+__name__\s*==/m};
function entry(files, lang){
  const N = Object.keys(files).filter(n => LANGS[lang].ext.includes(ext(n)) && !/^h/.test(ext(n))), bare = t => t.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ''); if (N.includes(LANGS[lang].main)) return LANGS[lang].main; if (lang === 'web') return N.find(n => ext(n) === 'html') || null;
  const m = MAIN[lang] && N.find(n => MAIN[lang].test(lang === 'python' ? files[n] : bare(files[n]))); if (m) return m; if (N.length === 1) return N[0]; if (lang !== 'python' && lang !== 'js') return null; const all = Object.values(files).join('\n'); return N.find(n => { const b = n.replace(/\.\w+$/, ''); return !new RegExp(lang === 'js' ? `require\\(["'](?:\\./)?${b}(?:\\.js)?["']` : `^\\s*(?:import|from)\\s+${b}\\b`, 'm').test(all); }) || N[0];
}
/* a name from another computer in the form used here: "my game.cc" → "my_game.cpp" */
const tidyName = n => { let b = String(n).split(/[\\/]/).pop().trim().replace(/\.(?:cc|cxx|c\+\+)$/i, '.cpp').replace(/\.(?:hh|hxx)$/i, '.hpp').replace(/\.htm$/i, '.html').replace(/\.log$/i, '.txt'); const e = ext(b); b = b.slice(0, b.length - e.length - 1).replace(/[^\w-]+/g, '_').slice(0, 40); if (!/^[A-Za-z_]/.test(b)) b = '_' + b.slice(0, 39); return `${b}.${e}`; };
const langOf = names => { const E = names.map(ext), has = (...x) => E.some(e => x.includes(e)); return has('cpp', 'hpp') ? 'cpp' : has('c') ? 'c' : has('java') ? 'java' : has('cs') ? 'cs' : has('py') ? 'python' : has('html') ? 'web' : has('js') ? 'js' : has('h') ? 'cpp' : null; };
function decode(u){ if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(u); if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder('utf-16be').decode(u); try { return new TextDecoder('utf-8', {fatal: true}).decode(u); } catch (e){ return u.includes(0) ? null : new TextDecoder('windows-1256').decode(u); } }
/* the files of a .zip: [{name, data}] */
async function unzip(u){
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength), out = []; let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('This .zip cannot be read'); let p = v.getUint32(e + 16, true), n = v.getUint16(e + 10, true), sum = 0;
  for (let i = 0; i < n && i < 2000 && p + 46 <= u.length && v.getUint32(p, true) === 0x02014b50; i++){ const how = v.getUint16(p + 10, true), flag = v.getUint16(p + 8, true), cs = v.getUint32(p + 20, true), us = v.getUint32(p + 24, true), a = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + a)); p += 46 + a + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (/\/$|(?:^|\/)(?:__MACOSX|\.|node_modules|cmake-build|x64|Debug|Release|bin|obj)[^/]*\//.test(name) || /(?:^|\/)\./.test(name) || !/\.\w+$/.test(name)) continue; if (us > LIMIT.file || (sum += us) > 5e6){ out.push({name, big: true}); continue; } if (flag & 1) throw new Error('This .zip has a password'); if (at + 30 > u.length) continue; const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), d = u.subarray(s, s + cs);
    if (how === 0) out.push({name, data: d}); else if (how === 8){ const R = new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), L = []; let k = 0; for (;;){ const {done, value} = await R.read(); if (done) break; k += value.length; if (k > LIMIT.file){ R.cancel(); break; } L.push(value); } if (k > LIMIT.file) out.push({name, big: true}); else out.push({name, data: new Uint8Array(await new Blob(L).arrayBuffer())}); } }
  return out;
}

/* ---------- a web project as one page ---------- */
/* Style and script files are put inside the page. The rules in front close the network and forms; the page also sits in a sandboxed frame. */
const RULES = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'";
function page(files, hook){
  const at = n => { const k = String(n).replace(/^\.\//, ''); return Object.prototype.hasOwnProperty.call(files, k) ? files[k] : null; }, attr = (t, a) => { const m = new RegExp(`\\s${a}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(t); return m ? m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3] : null; };
  const shut = (s, tag) => s.replace(new RegExp('</(' + tag + ')', 'gi'), '<\\/$1'), body = files['index.html']
    .replace(/<link\b[^>]*>/gi, t => { if (!/stylesheet/i.test(attr(t, 'rel') || '')) return t; const s = at(attr(t, 'href')); return s === null ? t : `<style>\n${shut(s, 'style')}\n</style>`; })
    .replace(/<script\b([^>]*)>\s*<\/script\s*>/gi, (t, a) => { const src = attr(' ' + a, 'src'), s = src === null ? null : at(src); return s === null ? t : `<script${/\btype\s*=\s*["']?module/i.test(a) ? ' type="module"' : ''}>\n${shut(s, 'script')}\n//# sourceURL=${src.replace(/^\.\//, '')}\n</script>`; });
  const dt = /^\s*<!doctype[^>]*>/i.exec(body); return `${dt ? dt[0] : ''}<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${RULES}"><script>${hook || ''}</script>${dt ? body.slice(dt[0].length) : body}`;
}
const X = {LANGS, EDITOR, LIMIT, HOST, RULES, ext, cleanName, cleanProject, cleanState, fresh, newId, ASK, KEY, live, entry, tidyName, langOf, decode, unzip, request, answer, places, bare, rename, secrets, gate, readsInput, page};
if (typeof module !== 'undefined' && module.exports) module.exports = X; else root.EC.coderun = X;
})(typeof window !== 'undefined' ? window : globalThis);
