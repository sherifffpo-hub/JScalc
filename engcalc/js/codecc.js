/* C and C++ on the device: clang and lld as WebAssembly (YoWASP, from jsDelivr, kept in the browser), and the small machine that runs their programs:
   files in memory, a clock, and a keyboard and a screen that the program can wait for.
   The compiler and the program each have a worker inside the closed frame of js/codebox.js; neither can reach the network or this page.
   EC.codecc = {load(tell), compiler, machine, headers(files), HEADERS, prepare(p)} */
(function(root){
'use strict';
const VER = '22.0.0-git20695-13', URL0 = `https://cdn.jsdelivr.net/npm/@yowasp/clang@${VER}/gen/`;
/* name: [size, SHA-256] : what is fetched must be exactly this */
const ASSETS = {'bundle.js': [253926, 'd0af4569bff0c5b50fa51916ebec3d8ec1f7e8721adadbcbb43207434e4305eb'], 'llvm.core2.wasm': [37626, '960c326eb9b5db7aedbc169540421587a2d3f3ff987e93d6ad5b4da43430ffd4'], 'llvm.core3.wasm': [0, '63680c043192abac4700bbda6a78e4c19b139fa086b1e872d1c6915d37a428a8'], 'llvm.core4.wasm': [0, 'f544dc9cc46f88a0f22d1b839a4fb0853dce2d6e231d880bd19754c59a5a234d'], 'llvm-resources.tar': [29634560, '3687836b08a7412da059c8ca041610a62fd74ec7b7e04f789f95a7f7ac2a4915'], 'llvm.core.wasm': [74467624, '543493113384141ee3a5a0007ed1064b9bce7e2db9636d0286c601d7d2c6af60']};
const TOTAL = 104.1e6;

/* =====================================================================  headers that only exist on Windows or in other compilers  */
const HEADERS = {
  /* taken in before every program: a screen without a buffer, system(), and names that Visual C++ and old books use */
  'ec.h': `#pragma GCC system_header
#ifndef EC_BASE
#define EC_BASE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#define EC_IN(n) __attribute__((import_module("ec"), import_name(#n)))
#ifdef __cplusplus
#define EC_FN inline
extern "C" {
#else
#define EC_FN static inline
#endif
EC_IN(key) int ec_key(void);
EC_IN(kbhit) int ec_kbhit(void);
EC_IN(unkey) void ec_unkey(int c);
EC_IN(sleep) void ec_sleep(int ms);
EC_IN(down) int ec_down(int vk);
EC_IN(beep) void ec_beep(int f, int ms);
EC_IN(raw) void ec_raw(int flags);
EC_IN(pos) int ec_pos(void);
EC_IN(ms) int ec_ms(void);
#ifdef __cplusplus
}
#endif
__attribute__((constructor)) static void ec_begin(void) { setvbuf(stdout, NULL, _IONBF, 0); }
EC_FN void ec_attr(int a) { static const char m[] = {0, 4, 2, 6, 1, 5, 3, 7}; if ((a & 255) == 7) { fputs("\\033[0m", stdout); return; } printf("\\033[0;%dm", ((a & 8) ? 90 : 30) + m[a & 7]); if (a & 0xF0) printf("\\033[%dm", ((a & 128) ? 100 : 40) + m[(a >> 4) & 7]); }
EC_FN int ec_system(const char *s) {
  if (!s) return 1;
  while (*s == ' ') s++;
  if (!strncasecmp(s, "cls", 3) || !strncasecmp(s, "clear", 5) || !strncasecmp(s, "reset", 5)) { fputs("\\033[H\\033[2J", stdout); return 0; }
  if (!strncasecmp(s, "pause", 5)) { if (!strchr(s, '>')) fputs("Press any key to continue . . . ", stdout); int c = ec_key(); if (c == 0 || c == 224) ec_key(); putchar('\\n'); return 0; }
  if (!strncasecmp(s, "color", 5)) { unsigned v = 7; sscanf(s + 5, "%x", &v); ec_attr((int)v); return 0; }
  if (!strncasecmp(s, "timeout", 7) || !strncasecmp(s, "sleep", 5)) { const char *p = s; while (*p && (*p < '0' || *p > '9')) p++; ec_sleep((int)(atof(p) * 1000)); return 0; }
  if (!strncasecmp(s, "mode", 4) || !strncasecmp(s, "title", 5) || !strncasecmp(s, "chcp", 4) || !strncasecmp(s, "stty", 4)) return 0;
  fprintf(stderr, "system(\\"%s\\"): there is no such command here\\n", s); return 1;
}
#define system ec_system
#ifdef __cplusplus
namespace std { using ::ec_system; }
#endif
EC_FN char *ec_gets(char *b) { char *p = b; int c = getchar(); if (c == EOF) return NULL; while (c != EOF && c != '\\n') { *p++ = (char)c; c = getchar(); } *p = 0; return b; }
#define gets ec_gets
#define __int64 long long
#define __cdecl
#define __stdcall
#define _sleep(ms) ec_sleep((int)(ms))
#define stricmp strcasecmp
#define _stricmp strcasecmp
#define strcmpi strcasecmp
#define strnicmp strncasecmp
#define _strnicmp strncasecmp
#define scanf_s scanf
#define sscanf_s sscanf
#define fscanf_s fscanf
#define printf_s printf
EC_FN char *itoa(int v, char *b, int base) { char t[40]; int i = 0, k = 0; unsigned u = v < 0 && base == 10 ? 0u - (unsigned)v : (unsigned)v; do { int d = (int)(u % (unsigned)base); t[i++] = (char)(d < 10 ? '0' + d : 'a' + d - 10); u /= (unsigned)base; } while (u); if (v < 0 && base == 10) b[k++] = '-'; while (i) b[k++] = t[--i]; b[k] = 0; return b; }
#define _itoa itoa
EC_FN char *strrev(char *s) { size_t i = 0, n = strlen(s); while (i + 1 < n) { char c = s[i]; s[i++] = s[--n]; s[n] = c; } return s; }
#define _strrev strrev
EC_FN char *strupr(char *s) { for (char *p = s; *p; p++) if (*p >= 'a' && *p <= 'z') *p -= 32; return s; }
EC_FN char *strlwr(char *s) { for (char *p = s; *p; p++) if (*p >= 'A' && *p <= 'Z') *p += 32; return s; }
EC_FN int ec_fopen_s(FILE **f, const char *n, const char *m) { *f = fopen(n, m); return *f ? 0 : 2; }
#define fopen_s ec_fopen_s
#endif
`,
  'conio.h': `#pragma GCC system_header
#ifndef EC_CONIO
#define EC_CONIO
#include <stdio.h>
#define BLACK 0
#define BLUE 1
#define GREEN 2
#define CYAN 3
#define RED 4
#define MAGENTA 5
#define BROWN 6
#define LIGHTGRAY 7
#define DARKGRAY 8
#define LIGHTBLUE 9
#define LIGHTGREEN 10
#define LIGHTCYAN 11
#define LIGHTRED 12
#define LIGHTMAGENTA 13
#define YELLOW 14
#define WHITE 15
#define _NOCURSOR 0
#define _NORMALCURSOR 2
EC_FN int *ec_col(void) { static int a = 7; return &a; }
EC_FN int getch(void) { fflush(stdout); return ec_key(); }
EC_FN int getche(void) { int c = getch(); if (c != EOF && c != 0 && c != 224) putchar(c == 13 ? '\\n' : c); return c; }
EC_FN int kbhit(void) { fflush(stdout); return ec_kbhit(); }
EC_FN int ungetch(int c) { ec_unkey(c); return c; }
EC_FN int putch(int c) { return putchar(c); }
EC_FN int cputs(const char *s) { return fputs(s, stdout); }
EC_FN void clrscr(void) { fputs("\\033[H\\033[2J", stdout); }
EC_FN void clreol(void) { fputs("\\033[K", stdout); }
EC_FN void gotoxy(int x, int y) { printf("\\033[%d;%dH", y, x); }
EC_FN int wherex(void) { return (ec_pos() & 0xFFFF) + 1; }
EC_FN int wherey(void) { return (ec_pos() >> 16) + 1; }
EC_FN void textcolor(int c) { *ec_col() = (*ec_col() & 0xF0) | (c & 15); ec_attr(*ec_col()); }
EC_FN void textbackground(int c) { *ec_col() = (*ec_col() & 15) | ((c & 15) << 4); ec_attr(*ec_col()); }
EC_FN void textattr(int a) { *ec_col() = a; ec_attr(a); }
EC_FN void _setcursortype(int t) { fputs(t ? "\\033[?25h" : "\\033[?25l", stdout); }
#define cprintf printf
#define cscanf scanf
#define _getch getch
#define _getche getche
#define _getwch getch
#define _kbhit kbhit
#define _putch putch
#define _cputs cputs
#define _ungetch ungetch
#define _cprintf printf
#endif
`,
  'termios.h': `#pragma GCC system_header
#ifndef EC_TERMIOS
#define EC_TERMIOS
typedef unsigned tcflag_t; typedef unsigned char cc_t; typedef unsigned speed_t;
struct termios { tcflag_t c_iflag, c_oflag, c_cflag, c_lflag; cc_t c_cc[32]; };
#define ISIG 1
#define ICANON 2
#define ECHO 8
#define ECHOE 16
#define ECHOK 32
#define ECHONL 64
#define IEXTEN 0100000
#define IXON 02000
#define ICRNL 0400
#define BRKINT 2
#define INPCK 020
#define ISTRIP 040
#define OPOST 1
#define CS8 060
#define VTIME 5
#define VMIN 6
#define TCSANOW 0
#define TCSADRAIN 1
#define TCSAFLUSH 2
#define TCIFLUSH 0
EC_FN int *ec_lf(void) { static int f = ICANON | ECHO | ISIG; return &f; }
EC_FN int tcgetattr(int fd, struct termios *t) { (void)fd; memset(t, 0, sizeof *t); t->c_lflag = (tcflag_t)*ec_lf(); t->c_cc[VMIN] = 1; return 0; }
EC_FN int tcsetattr(int fd, int a, const struct termios *t) { (void)fd; (void)a; *ec_lf() = (int)t->c_lflag; ec_raw(((t->c_lflag & ICANON) ? 0 : 1) | ((t->c_lflag & ECHO) ? 0 : 2) | ((t->c_lflag & ICANON) == 0 && t->c_cc[VMIN] == 0 ? 4 : 0)); return 0; }
EC_FN int tcflush(int fd, int q) { (void)fd; (void)q; return 0; }
EC_FN void cfmakeraw(struct termios *t) { t->c_lflag &= ~(tcflag_t)(ECHO | ICANON | ISIG); }
#endif
`,
  'sys/ioctl.h': `#pragma GCC system_header
#ifndef EC_IOCTL
#define EC_IOCTL
struct winsize { unsigned short ws_row, ws_col, ws_xpixel, ws_ypixel; };
#define TIOCGWINSZ 0x5413
#define FIONREAD 0x541B
EC_FN int ec_ioctl(int fd, unsigned long q, void *p) { (void)fd; if (q == TIOCGWINSZ) { struct winsize *w = (struct winsize *)p; w->ws_row = 30; w->ws_col = 80; w->ws_xpixel = w->ws_ypixel = 0; return 0; } if (q == FIONREAD) { *(int *)p = ec_kbhit() ? 1 : 0; return 0; } return -1; }
#define ioctl ec_ioctl
#endif
`,
  'windows.h': `#pragma GCC system_header
#ifndef EC_WINDOWS
#define EC_WINDOWS
#include <conio.h>
#include <time.h>
#include <wchar.h>
typedef unsigned int DWORD; typedef unsigned short WORD; typedef unsigned char BYTE; typedef int BOOL; typedef void *HANDLE; typedef void *HWND; typedef void *HINSTANCE; typedef void *LPVOID; typedef unsigned int UINT; typedef short SHORT; typedef int LONG; typedef int INT; typedef char CHAR; typedef char TCHAR; typedef wchar_t WCHAR; typedef const char *LPCSTR; typedef const char *LPCTSTR; typedef char *LPSTR; typedef const wchar_t *LPCWSTR; typedef DWORD *LPDWORD; typedef DWORD COLORREF; typedef unsigned long long ULONGLONG; typedef long long LONGLONG;
typedef struct _COORD { SHORT X, Y; } COORD;
typedef struct { SHORT Left, Top, Right, Bottom; } SMALL_RECT;
typedef struct { LONG left, top, right, bottom; } RECT;
typedef struct { LONG x, y; } POINT;
typedef struct { DWORD dwSize; BOOL bVisible; } CONSOLE_CURSOR_INFO, *PCONSOLE_CURSOR_INFO;
typedef struct { COORD dwSize; COORD dwCursorPosition; WORD wAttributes; SMALL_RECT srWindow; COORD dwMaximumWindowSize; } CONSOLE_SCREEN_BUFFER_INFO, *PCONSOLE_SCREEN_BUFFER_INFO;
typedef struct { DWORD cbSize; DWORD nFont; COORD dwFontSize; UINT FontFamily, FontWeight; WCHAR FaceName[32]; } CONSOLE_FONT_INFOEX;
typedef union { struct { DWORD LowPart; LONG HighPart; } u; LONGLONG QuadPart; } LARGE_INTEGER;
typedef struct { WORD wYear, wMonth, wDayOfWeek, wDay, wHour, wMinute, wSecond, wMilliseconds; } SYSTEMTIME;
#define WINAPI
#define TEXT(s) s
#define _T(s) s
#define INVALID_HANDLE_VALUE ((HANDLE)-1)
#define ENABLE_PROCESSED_INPUT 1
#define ENABLE_LINE_INPUT 2
#define ENABLE_ECHO_INPUT 4
#define ENABLE_WINDOW_INPUT 8
#define ENABLE_MOUSE_INPUT 16
#define ENABLE_QUICK_EDIT_MODE 64
#define ENABLE_EXTENDED_FLAGS 128
#define ENABLE_PROCESSED_OUTPUT 1
#define ENABLE_VIRTUAL_TERMINAL_PROCESSING 4
#define SW_HIDE 0
#define SW_SHOW 5
#define SW_MAXIMIZE 3
#define MB_OK 0
#define MB_OKCANCEL 1
#define MB_YESNO 4
#define MB_ICONERROR 16
#define MB_ICONINFORMATION 64
#define IDOK 1
#define IDYES 6
#define IDNO 7
#define GWL_STYLE -16
#define WS_MAXIMIZEBOX 0x10000
#define WS_SIZEBOX 0x40000
#define WS_THICKFRAME 0x40000
#define CP_UTF8 65001
#define VK_LBUTTON 1
#define VK_BACK 8
#define VK_TAB 9
#define VK_RETURN 13
#define VK_SHIFT 16
#define VK_CONTROL 17
#define VK_MENU 18
#define VK_ESCAPE 27
#define VK_SPACE 32
#define VK_PRIOR 33
#define VK_NEXT 34
#define VK_END 35
#define VK_HOME 36
#define VK_LEFT 37
#define VK_UP 38
#define VK_RIGHT 39
#define VK_DOWN 40
#define VK_INSERT 45
#define VK_DELETE 46
#define VK_NUMPAD0 96
#define VK_F1 112
#define VK_F2 113
#define VK_F3 114
#define VK_F4 115
#define VK_F5 116
#ifndef TRUE
#define TRUE 1
#define FALSE 0
#endif
#define STD_INPUT_HANDLE ((DWORD)-10)
#define STD_OUTPUT_HANDLE ((DWORD)-11)
#define STD_ERROR_HANDLE ((DWORD)-12)
#define FOREGROUND_BLUE 1
#define FOREGROUND_GREEN 2
#define FOREGROUND_RED 4
#define FOREGROUND_INTENSITY 8
#define BACKGROUND_BLUE 16
#define BACKGROUND_GREEN 32
#define BACKGROUND_RED 64
#define BACKGROUND_INTENSITY 128
#define RGB(r, g, b) ((COLORREF)((r) | ((g) << 8) | ((b) << 16)))
#define ZeroMemory(p, n) memset((p), 0, (n))
#define SND_FILENAME 0
#define SND_ASYNC 1
#define SND_LOOP 8
#define SND_ALIAS 0x10000
EC_FN void Sleep(DWORD ms) { fflush(stdout); ec_sleep((int)ms); }
EC_FN BOOL Beep(DWORD f, DWORD ms) { fflush(stdout); ec_beep((int)f, (int)ms); return TRUE; }
EC_FN BOOL MessageBeep(UINT t) { (void)t; ec_beep(700, 120); return TRUE; }
EC_FN HANDLE GetStdHandle(DWORD n) { return (HANDLE)(size_t)(n & 15); }
EC_FN BOOL SetConsoleTextAttribute(HANDLE h, WORD a) { (void)h; fflush(stdout); *ec_col() = a; ec_attr(a); return TRUE; }
EC_FN BOOL SetConsoleCursorPosition(HANDLE h, COORD c) { (void)h; fflush(stdout); printf("\\033[%d;%dH", c.Y + 1, c.X + 1); return TRUE; }
EC_FN int *ec_cur(void) { static int v = 1; return &v; }
EC_FN BOOL SetConsoleCursorInfo(HANDLE h, const CONSOLE_CURSOR_INFO *c) { (void)h; *ec_cur() = c->bVisible; fputs(c->bVisible ? "\\033[?25h" : "\\033[?25l", stdout); return TRUE; }
EC_FN BOOL GetConsoleCursorInfo(HANDLE h, CONSOLE_CURSOR_INFO *c) { (void)h; c->dwSize = 25; c->bVisible = *ec_cur(); return TRUE; }
EC_FN BOOL GetConsoleScreenBufferInfo(HANDLE h, CONSOLE_SCREEN_BUFFER_INFO *b) { (void)h; fflush(stdout); int p = ec_pos(); memset(b, 0, sizeof *b); b->dwSize.X = b->dwMaximumWindowSize.X = 80; b->dwSize.Y = b->dwMaximumWindowSize.Y = 30; b->wAttributes = (WORD)*ec_col(); b->srWindow.Right = 79; b->srWindow.Bottom = 29; b->dwCursorPosition.X = (SHORT)(p & 0xFFFF); b->dwCursorPosition.Y = (SHORT)(p >> 16); return TRUE; }
EC_FN BOOL SetConsoleScreenBufferSize(HANDLE h, COORD c) { (void)h; (void)c; return TRUE; }
EC_FN BOOL SetConsoleWindowInfo(HANDLE h, BOOL a, const SMALL_RECT *r) { (void)h; (void)a; (void)r; return TRUE; }
EC_FN BOOL SetCurrentConsoleFontEx(HANDLE h, BOOL a, CONSOLE_FONT_INFOEX *f) { (void)h; (void)a; (void)f; return TRUE; }
EC_FN BOOL GetCurrentConsoleFontEx(HANDLE h, BOOL a, CONSOLE_FONT_INFOEX *f) { (void)h; (void)a; f->dwFontSize.X = 8; f->dwFontSize.Y = 16; return TRUE; }
EC_FN BOOL FillConsoleOutputCharacter(HANDLE h, char c, DWORD n, COORD p, DWORD *w) { (void)h; if (w) *w = n; if (n > 80 * 30) n = 80 * 30; fputs("\\0337", stdout); if (c == ' ' && n >= 80 * 24 && !p.X && !p.Y) fputs("\\033[H\\033[2J", stdout); else { int x = p.X, y = p.Y; while (n) { char b[81]; int k = 0; while (k < 80 - x && n) { b[k++] = c; n--; } b[k] = 0; printf("\\033[%d;%dH%s", y + 1, x + 1, b); x = 0; y++; } } fputs("\\0338", stdout); return TRUE; }
EC_FN BOOL FillConsoleOutputAttribute(HANDLE h, WORD a, DWORD n, COORD p, DWORD *w) { (void)h; (void)a; (void)p; if (w) *w = n; return TRUE; }
EC_FN BOOL WriteConsoleOutputCharacter(HANDLE h, const char *s, DWORD n, COORD p, DWORD *w) { (void)h; if (w) *w = n; printf("\\0337\\033[%d;%dH%.*s\\0338", p.Y + 1, p.X + 1, (int)n, s); return TRUE; }
EC_FN BOOL WriteConsole(HANDLE h, const void *s, DWORD n, DWORD *w, void *r) { (void)h; (void)r; if (w) *w = n; fwrite(s, 1, n, stdout); return TRUE; }
EC_FN BOOL SetConsoleTitle(const char *s) { (void)s; return TRUE; }
EC_FN BOOL GetConsoleMode(HANDLE h, DWORD *m) { (void)h; *m = 7; return TRUE; }
EC_FN BOOL SetConsoleMode(HANDLE h, DWORD m) { (void)h; (void)m; return TRUE; }
EC_FN BOOL FlushConsoleInputBuffer(HANDLE h) { (void)h; while (ec_kbhit()) ec_key(); return TRUE; }
EC_FN HWND GetConsoleWindow(void) { return (HWND)0; }
EC_FN HWND GetForegroundWindow(void) { return (HWND)0; }
EC_FN BOOL ShowWindow(HWND w, int n) { (void)w; (void)n; return TRUE; }
EC_FN LONG GetWindowLong(HWND w, int n) { (void)w; (void)n; return 0; }
EC_FN LONG SetWindowLong(HWND w, int n, LONG v) { (void)w; (void)n; return v; }
EC_FN BOOL GetWindowRect(HWND w, RECT *r) { (void)w; memset(r, 0, sizeof *r); return TRUE; }
EC_FN BOOL MoveWindow(HWND w, int x, int y, int a, int b, BOOL c) { (void)w; (void)x; (void)y; (void)a; (void)b; (void)c; return TRUE; }
EC_FN SHORT GetAsyncKeyState(int k) { return ec_down(k) ? (SHORT)0x8001 : 0; }
EC_FN SHORT GetKeyState(int k) { return ec_down(k) ? (SHORT)0x8000 : 0; }
EC_FN DWORD GetTickCount(void) { return (DWORD)ec_ms(); }
EC_FN ULONGLONG GetTickCount64(void) { return (ULONGLONG)(DWORD)ec_ms(); }
EC_FN DWORD timeGetTime(void) { return (DWORD)ec_ms(); }
EC_FN BOOL QueryPerformanceFrequency(LARGE_INTEGER *p) { p->QuadPart = 1000000000LL; return TRUE; }
EC_FN BOOL QueryPerformanceCounter(LARGE_INTEGER *p) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); p->QuadPart = t.tv_sec * 1000000000LL + t.tv_nsec; return TRUE; }
EC_FN void GetLocalTime(SYSTEMTIME *s) { time_t t = time(NULL); struct tm *m = localtime(&t); s->wYear = (WORD)(m->tm_year + 1900); s->wMonth = (WORD)(m->tm_mon + 1); s->wDayOfWeek = (WORD)m->tm_wday; s->wDay = (WORD)m->tm_mday; s->wHour = (WORD)m->tm_hour; s->wMinute = (WORD)m->tm_min; s->wSecond = (WORD)m->tm_sec; s->wMilliseconds = 0; }
EC_FN int MessageBox(HWND w, const char *t, const char *c, UINT n) { (void)w; printf("\\n[%s] %s\\n", c ? c : "", t ? t : ""); if ((n & 15) == MB_YESNO) { fputs("(y/n) ", stdout); int k = getch(); putchar('\\n'); return k == 'y' || k == 'Y' || k == 13 ? IDYES : IDNO; } return IDOK; }
EC_FN BOOL PlaySound(const char *s, HANDLE h, DWORD f) { (void)s; (void)h; (void)f; return TRUE; }
EC_FN DWORD GetLastError(void) { return 0; }
EC_FN BOOL CloseHandle(HANDLE h) { (void)h; return TRUE; }
EC_FN void ExitProcess(UINT n) { exit((int)n); }
EC_FN BOOL SetConsoleOutputCP(UINT n) { (void)n; return TRUE; }
EC_FN BOOL SetConsoleCP(UINT n) { (void)n; return TRUE; }
EC_FN UINT GetConsoleOutputCP(void) { return CP_UTF8; }
#define FillConsoleOutputCharacterA FillConsoleOutputCharacter
#define WriteConsoleOutputCharacterA WriteConsoleOutputCharacter
#define WriteConsoleA WriteConsole
#define SetConsoleTitleA SetConsoleTitle
#define MessageBoxA MessageBox
#define PlaySoundA PlaySound
#if defined(__cplusplus) && !defined(NOMINMAX)
#include <algorithm>
using std::min; using std::max;
#endif
#endif
`,
  'bits/stdc++.h': `#pragma GCC system_header
#include <algorithm>
#include <array>
#include <bitset>
#include <cassert>
#include <cctype>
#include <cerrno>
#include <cfloat>
#include <chrono>
#include <climits>
#include <cmath>
#include <complex>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <deque>
#include <exception>
#include <fstream>
#include <functional>
#include <iomanip>
#include <iostream>
#include <iterator>
#include <limits>
#include <list>
#include <map>
#include <memory>
#include <numeric>
#include <optional>
#include <queue>
#include <random>
#include <set>
#include <sstream>
#include <stack>
#include <stdexcept>
#include <string>
#include <tuple>
#include <typeinfo>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <vector>
`, 'stdafx.h': '#include <stdio.h>\n', 'pch.h': '#include <stdio.h>\n', 'mmsystem.h': '#include <windows.h>\n', 'wincon.h': '#include <windows.h>\n', 'tchar.h': '#include <windows.h>\n', 'dos.h': '#include <windows.h>\n#define delay(ms) Sleep(ms)\n', 'process.h': '#include <stdlib.h>\n', 'iostream.h': '#include <iostream>\nusing namespace std;\n'};
/* the files as the compiler sees them: headers under the name the program writes, and "src/game.h" found although a project has no folders */
function prepare(files, lang){
  const F = {}, main = lang === 'c' ? 'main.c' : 'main.cpp', EC_ = {}; let vmain = false;
  for (const [n, t] of Object.entries(files)){ if (!/\.(?:c|cpp|h|hpp)$/.test(n)) continue; let s = t.replace(/\r\n?/g, '\n'); if (n === main) s = s.replace(/^([ \t]*)void(?=\s+main\s*\()/m, (m, a) => { vmain = true; return a + 'int '; }); F[n] = s; }
  for (const k in HEADERS) EC_[k] = HEADERS[k]; const base = q => q.split(/[\\/]/).pop();
  for (const t of Object.values(F)) for (const m of t.matchAll(/^[ \t]*#[ \t]*include[ \t]*([<"])([^>"\n]+)[>"]/gm)){ const w = m[2], l = w.toLowerCase(), b = base(w); if (EC_[w] === undefined && F[w] === undefined && Object.prototype.hasOwnProperty.call(HEADERS, l)) EC_[w] = HEADERS[l]; else if (/[\\/]/.test(w) && F[b] !== undefined && !/\.\./.test(w)) EC_[w.replace(/\\/g, '/')] = F[b]; else if (/^\.\.\//.test(w) && F[b] !== undefined) for (const n in F) F[n] = F[n].split(`"${w}"`).join(`"${b}"${' '.repeat(Math.max(0, w.length - b.length))}`); }
  /* a program that brings its own gotoxy(), or its own names for the colours, keeps them: the ones here step aside */
  { const own = Object.values(F).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"/g, ' '), fn = new Set([...own.matchAll(/(?:^|[;{}\n])[ \t]*(?:static\s+|inline\s+|extern\s+)*(?!return\b|else\b|new\b|delete\b|throw\b|case\b|goto\b|using\b)[A-Za-z_][\w:<>]*[\s*&]+([A-Za-z_]\w*)\s*\([^(){};]*\)\s*(?=\{)/g)].map(m => m[1])), nm = new Set([...own.matchAll(/\benum\b[^{;]*\{([^}]*)\}/g)].flatMap(m => m[1].match(/[A-Za-z_]\w*/g) || []).concat([...own.matchAll(/\b([A-Z][A-Z_]+)\s*(?:=(?!=)|\{)/g)].map(m => m[1]), [...own.matchAll(/^[ \t]*#[ \t]*define[ \t]+(\w+)/gm)].map(m => m[1])));
    for (const h of Object.keys(EC_)) if (typeof HEADERS[h] === 'string' && EC_[h] === HEADERS[h]){ let t = EC_[h]; for (const n of nm) if (t.includes(n)) t = t.replace(new RegExp(`^#define ${n} \\S+$`, 'm'), ''); for (const n of fn) if (new RegExp(`^EC_FN [^(]*\\b${n}\\(`, 'm').test(t)) t = t.split('\n').map(l => l[0] === '#' ? l : l.replace(new RegExp(`\\b${n}\\b`, 'g'), 'ec__' + n)).join('\n'); EC_[h] = t; } }
  const units = Object.keys(F).filter(n => /\.(?:c|cpp)$/.test(n)).sort((a, b) => (b === main) - (a === main) || a.localeCompare(b)), all = Object.values(F).join('\n');
  /* a .cpp that another file takes in is not compiled a second time */
  const inside = new Set(units.filter(n => n !== main && new RegExp(`#\\s*include\\s*"(?:[^"]*/)?${n.replace('.', '\\.')}"`).test(all)));
  return {files: F, ec: EC_, units: units.filter(n => !inside.has(n)), vmain, jump: /<c?setjmp(?:\.h)?>/.test(all), lang};
}

/* =====================================================================  the compiler's worker  */
function compiler(self){
  const P = self.postMessage.bind(self), text = b => new TextDecoder().decode(b); let api = null, lib = null; const done = new Map();
  const str = o => JSON.stringify(o);
  async function init(m){
    const A = m.assets; self.fetch = async u => { const n = String(u && u.url || u).split('/').pop(), b = A[n]; if (!b) throw new TypeError('There is no network here'); delete A[n]; return new Response(b, {headers: {'content-type': /wasm$/.test(n) ? 'application/wasm' : 'application/octet-stream', 'content-length': String(b.byteLength)}}); };
    const src = text(A['bundle.js']).replace(/import\.meta\.url/g, '"https://box.invalid/gen/bundle.js"'); delete A['bundle.js']; api = await import(URL.createObjectURL(new Blob([src], {type: 'text/javascript'}))); lib = {};
    for (const k in m.lib) lib[k] = new Uint8Array(await new Response(new Blob([m.lib[k]]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
  async function clang(args, files){ let s = ''; const D = new TextDecoder(); try { const out = await api.runClang(args, files, {stdout: () => {}, stderr: b => { if (b) s += D.decode(b, {stream: true}); }}); return {ok: true, out, s}; } catch (e){ if (e && e.code !== undefined || /Exited with status/.test(String(e))) return {ok: false, s}; return {ok: false, s: s + `\nThe compiler stopped: ${String(e && e.message || e).slice(0, 300)}`, sick: true}; } }
  async function build(m){
    const q = m.job, cpp = q.lang === 'cpp', tool = cpp ? 'clang++' : 'clang', EH = cpp ? ['-fwasm-exceptions', '-mllvm', '-wasm-use-legacy-eh=false'] : [], SJ = q.jump ? ['-mllvm', '-wasm-enable-sjlj', ...(cpp ? [] : ['-mllvm', '-wasm-use-legacy-eh=false'])] : [];
    const C = [cpp ? '-std=gnu++20' : '-std=gnu17', '-O1', '-Wall', '-Wno-return-mismatch', '-Wno-unknown-pragmas', '-fno-caret-diagnostics', '-fno-color-diagnostics', '-D_WASI_EMULATED_SIGNAL', '-D_WASI_EMULATED_PROCESS_CLOCKS', '-D_WASI_EMULATED_GETPID', '-D_WASI_EMULATED_MMAN', ...EH, ...SJ, '-I.', '-Iec', '-include', 'ec/ec.h'];
    const tree = {}; for (const n in q.files) tree[n] = q.files[n]; const ec = tree.ec = {}; for (const n in q.ec){ const S = n.split('/'); let d = ec; while (S.length > 1){ const k = S.shift(); d = d[k] = typeof d[k] === 'object' ? d[k] : {}; } d[S[0]] = q.ec[n]; }
    const heads = str([q.ec, Object.entries(q.files).filter(([n]) => !q.units.includes(n))]), objs = {}, L = []; let log = '', ok = true;
    for (const [i, u] of q.units.entries()){ const key = str([C, heads, u, q.files[u]]); let r = done.get(key); if (!r){ P({t: 'state', s: `Compiling ${u}…`}); const o = `o${i}.o`, x = await clang([tool, ...C, ...(cpp && /\.c$/.test(u) ? ['-x', 'c++'] : []), '-c', u, '-o', o], tree); r = {ok: x.ok, s: x.s, o: x.ok ? x.out[o] : null}; if (x.sick) return {ok: false, text: log + x.s, sick: true}; if (r.ok) done.set(key, r); if (done.size > 60) done.delete(done.keys().next().value); } log += r.s; if (!r.ok) ok = false; else { objs[`o${i}.o`] = r.o; L.push(`o${i}.o`); } }
    if (!ok) return {ok, text: log}; P({t: 'state', s: 'Linking…'});
    const x = await clang([tool, ...EH, ...SJ, ...L, ...(cpp ? ['-Leh', '-lunwind'] : []), ...(q.jump ? ['-lsetjmp'] : []), '-lc-printscan-long-double', '-lwasi-emulated-signal', '-lwasi-emulated-process-clocks', '-lwasi-emulated-getpid', '-lwasi-emulated-mman', '-Wl,--strip-debug', '-Wl,-z,stack-size=8388608', '-Wl,--stack-first', '-o', 'a.wasm'], {...objs, ...(cpp ? {eh: lib} : {})});
    return x.ok ? {ok: true, text: log, wasm: x.out['a.wasm']} : {ok: false, text: log + x.s, link: true, sick: x.sick};
  }
  let line = Promise.resolve();
  self.onmessage = e => { const m = e.data; line = line.then(async () => { try { if (m.t === 'init'){ await init(m); P({t: 'warm'}); } else if (m.t === 'build'){ const t = performance.now(), r = await build(m); P({t: 'built', id: m.id, ms: performance.now() - t, ...r}, r.wasm ? [r.wasm.buffer] : []); } } catch (x){ P({t: 'built', id: m.id || 0, ok: false, sick: true, text: 'The compiler could not start: ' + String(x && x.message || x).slice(0, 300)}); } }); };
}

/* =====================================================================  the worker in which the finished program runs  */
function machine(self, io){
  const enc = new TextEncoder(), dec = new TextDecoder(), JS = typeof WebAssembly.Suspending === 'function' && typeof WebAssembly.promising === 'function';
  self.onmessage = async e => {
    const d = e.data; if (io.heard(d)) return; if (d.t !== 'run') return;
    const wait = JS && d.wait, HALT = {halt: 1}, EXIT = {exit: 1}; let mem = null, code = 0; io.start(d.skip); io.begin(d.inputs, wait, () => { throw HALT; });
    const V = () => new DataView(mem.buffer), U = () => new Uint8Array(mem.buffer);
    /* ---------- files: the project's data files, in memory */
    const FS = new Map(), dirs = new Set(['']), old = new Map(); for (const n in d.files){ const b = enc.encode(d.files[n]); FS.set(n, {b, n: b.length}); old.set(n, d.files[n]); }
    const norm = s => { const o = []; for (const q of s.split('/')) if (q === '..') o.pop(); else if (q && q !== '.') o.push(q); return o.join('/'); }, path = (p, n) => norm(dec.decode(U().slice(p, p + n))), up = s => s.includes('/') ? s.slice(0, s.lastIndexOf('/')) : '';
    const fds = [{tty: 0}, {tty: 1}, {tty: 2}, {dir: ''}], fit = (f, n) => { if (n > f.b.length){ if (n > 5e7) return false; const b = new Uint8Array(Math.max(n, f.b.length * 2, 256)); b.set(f.b); f.b = b; } if (n > f.n) f.n = n; return true; };
    const iov = (p, n) => { const v = V(), o = []; for (let i = 0; i < n; i++) o.push([v.getUint32(p + 8 * i, true), v.getUint32(p + 8 * i + 4, true)]); return o; };
    const T0 = d.t0, C0 = performance.now(); let still = 0; const clock = id => { const t = wait ? performance.now() - C0 : (still += .01); return id === 0 ? BigInt(Math.round((T0 + t) * 1000)) * 1000n : BigInt(Math.round((t + 1000) * 1e6)); };
    let s = d.seed >>> 0 || 1; const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s & 255; };
    /* ---------- where the cursor is, for programs that ask */
    let cr = 0, cc = 0, hold = ''; const track = t => { t = hold + t; hold = ''; const R = /\x1b\[(\d*)(?:;(\d*))?([A-Za-z])|\x1b[78]|\x1b(?:\[[\d;?]*)?$|[\n\r\b]|[^\x1b\n\r\b]+|\x1b/g; let m; while ((m = R.exec(t))){ const x = m[0]; if (m[3]){ if (m[3] === 'H'){ cr = Math.max(0, (+m[1] || 1) - 1); cc = Math.max(0, (+m[2] || 1) - 1); } } else if (x[0] === '\x1b'){ if (R.lastIndex === t.length && x.length < 30 && !/[78]$/.test(x)) hold = x; } else if (x === '\n'){ cr = Math.min(29, cr + 1); cc = 0; } else if (x === '\r') cc = 0; else if (x === '\b') cc = Math.max(0, cc - 1); else cc += x.length; } };
    const D = [null, new TextDecoder(), new TextDecoder()], say = (fd, b) => { const t = D[fd].decode(b, {stream: true}); if (t){ track(t); io.write(t, fd === 2 ? 'err' : 'out'); } if (io.dead) throw EXIT; };
    /* ---------- the keyboard */
    let buf = new Uint8Array(0), end = false, raw = 0; const soft = f => { const r = f(); return r && r.then ? r : r; };
    const give = (p, n, nw) => { const v = iov(p, n); let k = 0; for (const [a, l] of v){ const m = Math.min(l, buf.length); U().set(buf.subarray(0, m), a); buf = buf.subarray(m); k += m; if (!buf.length) break; } V().setUint32(nw, k, true); return 0; };
    function stdin(p, n, nw){
      if (buf.length) return give(p, n, nw); if (end){ end = false; V().setUint32(nw, 0, true); return 0; }
      if (raw & 1){ const got = k => { if (k === null){ end = true; return stdin(p, n, nw); } const t = io.ansi(k); buf = enc.encode(t); if (!(raw & 2)) io.write(t === '\x7f' ? '\b \b' : t, 'in'); return give(p, n, nw); }; if ((raw & 4 || fds[0].nb) && !io.hit()){ if (raw & 4){ V().setUint32(nw, 0, true); return 0; } return 6; } const k = io.key(true); return k && k.then ? k.then(got) : got(k); }
      if (fds[0].nb && !io.ready()) return 6; const got = l => { if (l === null){ end = true; return stdin(p, n, nw); } track(l + '\n'); buf = enc.encode(l + '\n'); return give(p, n, nw); }; const l = io.line(); return l && l.then ? l.then(got) : got(l);
    }
    const stat = (p, type, size) => { const v = V(); for (let i = 0; i < 64; i += 8) v.setBigUint64(p + i, 0n, true); v.setUint8(p + 16, type); v.setBigUint64(p + 24, 1n, true); v.setBigUint64(p + 32, BigInt(size), true); return 0; };
    const W = {
      args_sizes_get: (a, b) => { V().setUint32(a, 1, true); V().setUint32(b, 5, true); return 0; }, args_get: (a, b) => { V().setUint32(a, b, true); U().set(enc.encode('main\0'), b); return 0; },
      environ_sizes_get: (a, b) => { V().setUint32(a, 1, true); V().setUint32(b, 11, true); return 0; }, environ_get: (a, b) => { V().setUint32(a, b, true); U().set(enc.encode('TERM=xterm\0'), b); return 0; },
      clock_res_get: (i, p) => { V().setBigUint64(p, 1000000n, true); return 0; }, clock_time_get: (i, x, p) => { V().setBigUint64(p, clock(i), true); return 0; },
      random_get: (p, n) => { const u = U(); for (let i = 0; i < n; i++) u[p + i] = rnd(); return 0; }, proc_exit: c => { code = c; throw EXIT; }, sched_yield: () => 0,
      fd_prestat_get: (f, p) => { if (f !== 3) return 8; V().setUint8(p, 0); V().setUint32(p + 4, 1, true); return 0; }, fd_prestat_dir_name: (f, p, n) => { U().set(enc.encode('/').subarray(0, n), p); return 0; },
      fd_fdstat_get: (f, p) => { const h = fds[f]; if (!h) return 8; const v = V(); v.setUint8(p, h.tty !== undefined ? 2 : h.dir !== undefined ? 3 : 4); v.setUint16(p + 2, (h.app ? 1 : 0) | (h.nb ? 4 : 0), true); const R = h.tty !== undefined ? 0x1fffffffn & ~0x24n : 0x1fffffffn; v.setBigUint64(p + 8, R, true); v.setBigUint64(p + 16, R, true); return 0; },
      fd_fdstat_set_flags: (f, g) => { const h = fds[f]; if (!h) return 8; h.app = !!(g & 1); h.nb = !!(g & 4); return 0; }, fd_fdstat_set_rights: () => 0, fd_advise: () => 0, fd_allocate: () => 0, fd_datasync: () => 0, fd_sync: () => 0, fd_filestat_set_times: () => 0, path_filestat_set_times: () => 0,
      fd_close: f => { if (!fds[f]) return 8; if (f > 3) fds[f] = null; return 0; }, fd_renumber: (a, b) => { fds[b] = fds[a]; fds[a] = null; return 0; },
      fd_filestat_get: (f, p) => { const h = fds[f]; return !h ? 8 : h.tty !== undefined ? stat(p, 2, 0) : h.dir !== undefined ? stat(p, 3, 0) : stat(p, 4, h.f.n); }, fd_filestat_set_size: (f, n) => { const h = fds[f]; if (!h || !h.f) return 8; if (Number(n) < h.f.n) h.f.n = Number(n); else fit(h.f, Number(n)); return 0; },
      path_filestat_get: (f, x, p, n, o) => { const q = path(p, n); return dirs.has(q) ? stat(o, 3, 0) : FS.has(q) ? stat(o, 4, FS.get(q).n) : 44; },
      path_open: (f, x, p, n, of, r1, r2, g, o) => { const q = path(p, n); let h; if (dirs.has(q)) h = {dir: q}; else { let t = FS.get(q); if (of & 2) return t ? 54 : 44; if (!t){ if (!(of & 1)) return 44; if (!dirs.has(up(q))) return 44; if (FS.size > 200) return 51; t = {b: new Uint8Array(256), n: 0}; FS.set(q, t); } else if (of & 4) return 20; if (of & 8) t.n = 0; h = {f: t, at: 0, app: !!(g & 1)}; } let k = 4; while (fds[k]) k++; if (k > 200) return 33; fds[k] = h; V().setUint32(o, k, true); return 0; },
      path_unlink_file: (f, p, n) => FS.delete(path(p, n)) ? 0 : 44, path_rename: (f, p, n, g, p2, n2) => { const a = path(p, n), b = path(p2, n2), t = FS.get(a); if (!t) return 44; FS.delete(a); FS.set(b, t); return 0; }, path_create_directory: (f, p, n) => { const q = path(p, n); if (dirs.has(q) || FS.has(q)) return 20; dirs.add(q); return 0; }, path_remove_directory: (f, p, n) => dirs.delete(path(p, n)) ? 0 : 44, path_readlink: () => 28,
      fd_readdir: (f, p, n, ck, o) => { const h = fds[f]; if (!h || h.dir === undefined) return 8; const L = [['.', 3], ['..', 3]]; for (const q of dirs) if (q && up(q) === h.dir) L.push([q.split('/').pop(), 3]); for (const q of FS.keys()) if (up(q) === h.dir) L.push([q.split('/').pop(), 4]); let k = 0; for (let i = Number(ck); i < L.length && k < n; i++){ const nm = enc.encode(L[i][0]), b = new Uint8Array(24 + nm.length), v = new DataView(b.buffer); v.setBigUint64(0, BigInt(i + 1), true); v.setUint32(16, nm.length, true); v.setUint8(20, L[i][1]); b.set(nm, 24); const c = b.subarray(0, Math.min(b.length, n - k)); U().set(c, p + k); k += c.length; } V().setUint32(o, k, true); return 0; },
      fd_write: (f, p, n, o) => { const h = fds[f]; if (!h || h.dir !== undefined) return 8; let k = 0; for (const [a, l] of iov(p, n)){ const b = U().subarray(a, a + l); if (h.tty !== undefined) say(h.tty || 1, b); else { if (h.app) h.at = h.f.n; if (!fit(h.f, h.at + l)) return 51; h.f.b.set(U().subarray(a, a + l), h.at); h.at += l; } k += l; } V().setUint32(o, k, true); return 0; },
      fd_pwrite: (f, p, n, at, o) => { const h = fds[f]; if (!h || !h.f) return 8; const s0 = h.at; h.at = Number(at); const r = W.fd_write(f, p, n, o); h.at = s0; return r; },
      fd_read: (f, p, n, o) => { const h = fds[f]; if (!h) return 8; if (h.dir !== undefined) return 31; if (h.tty !== undefined) return stdin(p, n, o); let k = 0; for (const [a, l] of iov(p, n)){ const m = Math.max(0, Math.min(l, h.f.n - h.at)); U().set(h.f.b.subarray(h.at, h.at + m), a); h.at += m; k += m; if (m < l) break; } V().setUint32(o, k, true); return 0; },
      fd_pread: (f, p, n, at, o) => { const h = fds[f]; if (!h || !h.f) return 8; const s0 = h.at; h.at = Number(at); const r = W.fd_read(f, p, n, o); h.at = s0; return r; },
      fd_seek: (f, at, w, o) => { const h = fds[f]; if (!h) return 8; if (!h.f) return 70; const q = Number(at) + (w === 1 ? h.at : w === 2 ? h.f.n : 0); if (q < 0) return 28; h.at = q; V().setBigUint64(o, BigInt(q), true); return 0; }, fd_tell: (f, o) => { const h = fds[f]; if (!h || !h.f) return 8; V().setBigUint64(o, BigInt(h.at), true); return 0; },
      poll_oneoff: (p, o, n, ne) => { const v = V(); let ms = Infinity, key = -1; const L = []; for (let i = 0; i < n; i++){ const q = p + 48 * i, t = v.getUint8(q + 8); L.push([v.getBigUint64(q, true), t]); if (t === 0){ let x = Number(v.getBigUint64(q + 24, true)); if (v.getUint16(q + 40, true) & 1) x -= Number(clock(v.getUint32(q + 16, true))); ms = Math.min(ms, Math.max(0, x / 1e6)); } else if (t === 1 && fds[v.getUint32(q + 16, true)] === fds[0]) key = i; else ms = 0; }
        const out = hit => { const v = V(); let k = 0; L.forEach(([u, t], i) => { if (hit && i !== key || !hit && i === key) return; const q = o + 32 * k++; v.setBigUint64(q, u, true); v.setUint16(q + 8, 0, true); v.setUint8(q + 10, t); v.setBigUint64(q + 16, 1n, true); v.setUint16(q + 24, 0, true); }); V().setUint32(ne, k, true); return 0; };
        if (key < 0){ const r = io.sleep(ms); return r && r.then ? r.then(() => out(false)) : out(false); } if (io.hit() || buf.length || !(raw & 1) && io.ready()) return out(true); const r = io.either(ms); return r && r.then ? r.then(out) : out(!!r); }
    };
    const G = {key: () => io.code(), kbhit: () => io.kbhit(), unkey: c => io.back(c), sleep: ms => io.sleep(Math.max(0, ms)), down: k => io.down(k) ? 1 : 0, beep: (f, ms) => { io.flush(); io.post({t: 'beep', f, ms}); return io.sleep(Math.min(5000, Math.max(0, ms))); }, raw: f => { raw = f; if (f & 1) io.keys(); }, pos: () => cr << 16 | cc & 0xFFFF, ms: () => Math.round(wait ? performance.now() - C0 : (still += 1)) | 0};
    const PAUSE = {fd_read: 1, poll_oneoff: 1, key: 1, kbhit: 1, sleep: 1, beep: 1}, t = performance.now(); let ok = true, msg = '', trap = '';
    try {
      const mod = await WebAssembly.compile(d.wasm), imp = {}; for (const i of WebAssembly.Module.imports(mod)){ const S = i.module === 'ec' ? G : W, f = S[i.name] || (() => 52); (imp[i.module] = imp[i.module] || {})[i.name] = wait && PAUSE[i.name] ? new WebAssembly.Suspending(f) : f; }
      const x = await WebAssembly.instantiate(mod, imp); mem = x.exports.memory; io.post({t: 'state', s: 'Running…'}); if (wait) await WebAssembly.promising(x.exports._start)(); else x.exports._start();
    } catch (x){
      if (x === HALT) return; if (x !== EXIT && !(x && x.exit)){ ok = false; code = 1; trap = String(x && x.message || x); const at = (String(x && x.stack || '').match(/wasm-function\[\d+\]|at (?:async )?([\w:~<>*, .&]+?)(?:\(.*?\))? \(wasm/g) || []).map(q => /at (?:async )?(?:a\.wasm\.)?([\w:~]+)/.exec(q)).filter(Boolean).map(q => q[1]).find(q => !/^(?:_start|__(?!original_main|main_argc_argv)|std::|abort|operator|dl|free|memcpy)/.test(q) && q !== 'wasm');
        const o = x instanceof WebAssembly.CompileError ? 'This browser is too old to run the compiled program. Update it, or tap “on this device” above to run on godbolt.org.' : /out of bounds|unaligned/i.test(trap) ? 'The program used memory that is not its own: an index outside an array, or a pointer that points nowhere (segmentation fault).' : /divide by zero|remainder by zero/i.test(trap) ? 'A whole number was divided by zero.' : /unreachable/i.test(trap) ? 'The program stopped itself (abort, a failed assert, or a function that should return a value and does not).' : /Maximum call stack|stack/i.test(trap) ? 'A function called itself too many times (stack overflow).' : x instanceof WebAssembly.Exception || typeof WebAssembly.Exception === 'function' && x instanceof WebAssembly.Exception ? 'An exception was thrown and nothing caught it: there is a throw without a matching catch.' : /memory/i.test(trap) ? 'The program ran out of memory.' : 'The program stopped: ' + trap; msg = o + (at ? ` It happened in ${at === '__original_main' || at === '__main_void' || at === '__main_argc_argv' ? 'main' : at}().` : '') + '\n'; }
    }
    if (io.dead) return; if (msg) io.write((cc ? '\n' : '') + msg, 'err'); io.flush(); let k = 0; for (const [n, f] of FS){ if (k > 20 || f.n > 200000) continue; let s2; try { s2 = new TextDecoder('utf-8', {fatal: true}).decode(f.b.subarray(0, f.n)); } catch (x){ continue; } if (old.get(n) !== s2 && !s2.includes('\0')){ k++; io.post({t: 'file', name: n, s: s2}); } }
    io.post({t: 'end', ok, code, ms: Math.max(0, performance.now() - t - io.idle()), at: null, bad: !ok});
  };
}

/* =====================================================================  getting the compiler (on the page)  */
let kept = null;
async function load(tell){
  const box = await (typeof caches === 'undefined' ? Promise.resolve(null) : caches.open('ec-cxx-' + VER).catch(() => null)), out = {}; let got = 0, last = 0;
  for (const [n, [, sum]] of Object.entries(ASSETS)){
    const u = URL0 + n; let r = box && await box.match(u).catch(() => null), b = r && await r.arrayBuffer().catch(() => null);
    if (!b){ r = await fetch(u, {credentials: 'omit', referrerPolicy: 'no-referrer'}); if (!r.ok) throw new Error('load'); const L = [], R = r.body.getReader(); let size = 0; for (;;){ const {done, value} = await R.read(); if (done) break; L.push(value); size += value.length; if (size > 1.2e8) throw new Error('load'); if (Date.now() - last > 200){ last = Date.now(); tell(`Getting the C++ compiler… ${Math.min(99, Math.round((got + size) / TOTAL * 100))}%`); } }
      b = await new Blob(L).arrayBuffer(); if (root.crypto && crypto.subtle){ const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join(''); if (h !== sum) throw new Error('The compiler that arrived is not the expected one, so it was not used'); }
      if (box) await box.put(u, new Response(b.slice(0), {headers: {'content-type': 'application/octet-stream'}})).catch(() => {}); }
    got += b.byteLength; out[n] = b; }
  if (typeof caches !== 'undefined') caches.keys().then(K => K.filter(k => k.startsWith('ec-cxx-') && k !== 'ec-cxx-' + VER).forEach(k => caches.delete(k))).catch(() => {});
  if (!kept){ if (!root.EC.cxxlib) await new Promise((ok, no) => { const s = document.createElement('script'), me = [...document.scripts].find(q => /codecc\.js/.test(q.src)); s.src = 'vendor/cxx/lib.js' + (me && /\?.*/.exec(me.src) || [''])[0]; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.append(s); }); kept = {}; for (const k in root.EC.cxxlib) kept[k] = Uint8Array.from(atob(root.EC.cxxlib[k]), c => c.charCodeAt(0)); root.EC.cxxlib = null; }
  return {assets: out, lib: kept};
}
const X = {VER, URL0, HEADERS, prepare, compiler, machine, load, ASSETS};
if (typeof module !== 'undefined' && module.exports) module.exports = X; else root.EC.codecc = X;
})(typeof window !== 'undefined' ? window : globalThis);
