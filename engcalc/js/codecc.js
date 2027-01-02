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
EC_IN(note) void ec_note(int kind);
EC_IN(heap) void ec_heap(void *p, int n); /* for the trace: n = -1 when it is given back */
#ifdef __cplusplus
}
#endif
__attribute__((constructor)) static void ec_begin(void) { setvbuf(stdout, NULL, _IONBF, 0); }
#ifdef EC_PLAIN
/* just before main(): wipes the stack that the start of the program used, so that an unset variable of main() is seen to be unset */
#ifdef __cplusplus
extern "C" {
#endif
int __real___main_void(void);
__attribute__((weak, noinline)) void ec_wipe(void) { char a[60000]; memset(a, 0xCC, sizeof a); }
__attribute__((weak)) int __wrap___main_void(void) { ec_wipe(); return __real___main_void(); }
#ifdef __cplusplus
}
#endif
#endif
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
#ifdef EC_MALLOC
/* a trace shows what malloc gives too */
EC_FN void *ec_malloc(size_t n) { void *p = malloc(n); if (p) { memset(p, 0xCD, n); ec_heap(p, (int)n); } return p; }
EC_FN void *ec_calloc(size_t a, size_t b) { void *p = calloc(a, b); if (p) ec_heap(p, (int)(a * b)); return p; }
EC_FN void *ec_realloc(void *q, size_t n) { void *p = realloc(q, n); if (p) { if (q) ec_heap(q, -1); ec_heap(p, (int)n); } return p; }
EC_FN void ec_free(void *p) { if (p) ec_heap(p, -1); free(p); }
#define malloc(n) ec_malloc(n)
#define calloc(a, b) ec_calloc(a, b)
#define realloc(p, n) ec_realloc(p, n)
#define free(p) ec_free(p)
#ifdef __cplusplus
namespace std { using ::ec_malloc; using ::ec_calloc; using ::ec_realloc; using ::ec_free; }
#endif
#endif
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
/* cin >> p for a char *p: C++20 took it away, courses and Visual C++ still use it */
#if defined(__cplusplus) && defined(EC_CHARP)
#include <istream>
#include <type_traits>
namespace std { template <class C, class = enable_if_t<is_same_v<remove_cv_t<remove_reference_t<C>>, char *>>> istream &operator>>(istream &in, C &&p) {
  istream::sentry ok(in); if (!ok) return in; streamsize w = in.width(), n = 0; for (; w <= 0 || n < w - 1; n++) { int c = in.rdbuf()->sgetc(); if (c == EOF) { in.setstate(ios_base::eofbit); break; } if (c == ' ' || (c >= 9 && c <= 13)) break; p[n] = (char)c; in.rdbuf()->sbumpc(); }
  p[n] = 0; in.width(0); if (!n) in.setstate(ios_base::failbit); return in; } }
#endif
/* small class programs: new and delete fill memory with the same values as the debug heap of Visual C++, so that garbage looks like garbage
   (0xCD new, 0xDD deleted, 0xFD past the end), and what is deleted stays readable for a while instead of being handed out again */
#if defined(__cplusplus) && defined(EC_PLAIN)
#include <new>
struct ec_blk { size_t n; unsigned tag, a, b; };
inline ec_blk *ec_old[4096]; inline unsigned ec_at = 0; inline size_t ec_kept = 0;
__attribute__((weak)) void *operator new(size_t n) {
  ec_blk *b = n < 0x7FFFFF00u ? (ec_blk *)malloc(sizeof(ec_blk) + n + 16) : nullptr; if (!b) throw std::bad_alloc();
  b->n = n; b->tag = 0xEC11A11Eu; b->a = b->b = 0xFDFDFDFDu; memset(b + 1, 0xCD, n); memset((char *)(b + 1) + n, 0xFD, 16); ec_heap(b + 1, (int)n); return b + 1;
}
__attribute__((weak)) void operator delete(void *p) noexcept {
  if (!p) return; ec_blk *b = (ec_blk *)p - 1;
  if (b->tag == 0xEC0DEAD0u) { ec_note(0); return; } if (((size_t)p & 15) || b->tag != 0xEC11A11Eu) { ec_note(1); return; }
  for (int i = 0; i < 16; i++) if (((unsigned char *)p)[b->n + i] != 0xFD) { ec_note(2); break; }
  ec_heap(p, -1); b->tag = 0xEC0DEAD0u; memset(p, 0xDD, b->n); ec_kept += b->n; ec_blk *&o = ec_old[ec_at++ & 4095]; if (o) { ec_kept -= o->n; o->tag = 0; free(o); } o = b;
  for (unsigned i = ec_at; ec_kept > 8000000 && i < ec_at + 4095; i++) { ec_blk *&q = ec_old[i & 4095]; if (q) { ec_kept -= q->n; q->tag = 0; free(q); q = nullptr; } }
}
__attribute__((weak)) void operator delete(void *p, size_t) noexcept { operator delete(p); }
extern "C" { __attribute__((weak)) void __ubsan_handle_type_mismatch_minimal_abort() { fflush(stdout); ec_note(3); fputs("\\nA pointer that is NULL was used with -> or * or [ ]. Visual C++ stops there with an access violation.\\n", stderr); exit(1); } }
#endif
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
/* text that went through Word or a PDF: curved quotes, long dashes, arrows and hard spaces become what was typed; what is inside "…" and comments stays */
const WORD = {'\u2192': '->', '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u2264': '<=', '\u2265': '>=', '\u2260': '!=', '\u00d7': '*', '\u00f7': '/', '\u00a0': ' ', '\u2002': ' ', '\u2003': ' ', '\u2009': ' ', '\u200b': '', '\ufeff': ''};
function tidy(s){
  if (!/[\u2018\u2019\u201c-\u201e\u2192\u2013\u2014\u2212\u2264\u2265\u2260\u00d7\u00f7\u00a0\u2002\u2003\u2009\u200b\ufeff]/.test(s)) return s;
  return s.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n\u201c-\u201e])*"|["\u201c-\u201e]((?:\\.|[^"\\\n\u201c-\u201e])*)["\u201c-\u201e]|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n\u2018\u2019])*'|['\u2018\u2019]((?:\\.|[^'\\\n\u2018\u2019]){1,4})['\u2018\u2019]|(?<=[\w)\]])[\u2013\u2014](?=\s*[;),])|[\u2192\u2013\u2014\u2212\u2264\u2265\u2260\u00d7\u00f7\u00a0\u2002\u2003\u2009\u200b\ufeff]/g, (m, d, q, at) => d !== undefined ? `"${d}"` : q !== undefined ? `'${q}'` : m.length > 1 ? m : /[\u2013\u2014]/.test(m) && /[\w)\]]/.test(s[at - 1] || '') && /^\s*[;),]/.test(s.slice(at + 1, at + 20)) ? '--' : WORD[m] !== undefined ? WORD[m] : m);
}
const bare = s => s.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' '), noStr = s => bare(s).replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""');
/* a program copied from a book or an exam often starts at "class": the two lines every C++ program of a course begins with are put in front */
function intro(s){ const t = noStr(s); if (/^[ \t]*#[ \t]*include\b/m.test(s) || /\bimport\s+std\b/.test(t) || !/\b(?:cout|cin|cerr|endl)\b/.test(t)) return ''; return '#include <iostream>\n' + (/\busing\s+namespace\s+std\b/.test(t) || !/(?:^|[^:\w])(?:cout|cin|cerr|endl)\b/.test(t) ? '' : 'using namespace std;\n'); }
/* how wide the console of this program is: a game that keeps its screen in char X[24][75] and prints it without new lines counts on 75 places in a line */
function width(all){
  const t = bare(all), val = w => { if (/^\d+$/.test(w)) return +w; const m = new RegExp(`#[ \\t]*define[ \\t]+${w}[ \\t]+(\\d+)|\\b(?:const|constexpr)\\s+(?:int|const|\\s)*\\s*${w}\\s*=\\s*(\\d+)`).exec(t); return m ? +(m[1] || m[2]) : 0; };
  const W = [...t.matchAll(/\bchar\s+\w+\s*\[[^\]\n]*\]\s*\[\s*(\w+)\s*\]/g)].map(m => val(m[1])).filter(n => n > 30 && n <= 400), P = [...t.matchAll(/(?:\bcout\b|\bprintf\s*\(|\bputchar\s*\()([^;]*?\w\s*\[[^\]]+\]\s*\[[^\]]+\][^;]*);([\s}]*)([^;{}]*)/g)], nl = /\bendl\b|\\n|\bputs\b/;
  const hard = W.length > 0 && P.length > 0 && !P.some(m => nl.test(m[1]) || m[2].includes('}') && nl.test(m[3]) || nl.test(m[3])); return {cols: hard ? Math.max(...W) : Math.max(80, ...W), hard};
}
/* bytes over 127 that are letters of the old console (205 is a double line) or UTF-8? A program that has such letters in its own text, or asks for UTF-8, means UTF-8 */
const utf8 = (all, data) => { const t = bare(all); return /[^\x00-\x7f]/.test(t + data) || /\\[uU][0-9a-fA-F]{4}|u8["']|65001|CP_UTF8|\\x[eE]2\\x[89abAB]|\\x[dD][89]\\x|\\342\\/.test(t); };
/* the files as the compiler sees them: headers under the name the program writes, and "src/game.h" found although a project has no folders */
function prepare(files, lang, trace){
  const F = {}, main = lang === 'c' ? 'main.c' : 'main.cpp', EC_ = {}; let vmain = false;
  for (const [n, t] of Object.entries(files)){ if (!/\.(?:c|cpp|h|hpp)$/.test(n)) continue; let s = tidy(t.replace(/\r\n?/g, '\n')); if (n === main) s = s.replace(/^([ \t]*)void(?=\s+main\s*\()/m, (m, a) => { vmain = true; return a + 'int '; }); F[n] = s; }
  for (const k in HEADERS) EC_[k] = HEADERS[k]; const base = q => q.split(/[\\/]/).pop();
  for (const t of Object.values(F)) for (const m of t.matchAll(/^[ \t]*#[ \t]*include[ \t]*([<"])([^>"\n]+)[>"]/gm)){ const w = m[2], l = w.toLowerCase(), b = base(w); if (EC_[w] === undefined && F[w] === undefined && Object.prototype.hasOwnProperty.call(HEADERS, l)) EC_[w] = HEADERS[l]; else if (/[\\/]/.test(w) && F[b] !== undefined && !/\.\./.test(w)) EC_[w.replace(/\\/g, '/')] = F[b]; else if (/^\.\.\//.test(w) && F[b] !== undefined) for (const n in F) F[n] = F[n].split(`"${w}"`).join(`"${b}"${' '.repeat(Math.max(0, w.length - b.length))}`); }
  /* a program that brings its own gotoxy(), or its own names for the colours, keeps them: the ones here step aside */
  { const own = Object.values(F).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"/g, ' '), fn = new Set([...own.matchAll(/(?:^|[;{}\n])[ \t]*(?:static\s+|inline\s+|extern\s+)*(?!return\b|else\b|new\b|delete\b|throw\b|case\b|goto\b|using\b)[A-Za-z_][\w:<>]*[\s*&]+([A-Za-z_]\w*)\s*\([^(){};]*\)\s*(?=\{)/g)].map(m => m[1])), nm = new Set([...own.matchAll(/\benum\b[^{;]*\{([^}]*)\}/g)].flatMap(m => m[1].match(/[A-Za-z_]\w*/g) || []).concat([...own.matchAll(/\b([A-Z][A-Z_]+)\s*(?:=(?!=)|\{)/g)].map(m => m[1]), [...own.matchAll(/^[ \t]*#[ \t]*define[ \t]+(\w+)/gm)].map(m => m[1])));
    for (const h of Object.keys(EC_)) if (typeof HEADERS[h] === 'string' && EC_[h] === HEADERS[h]){ let t = EC_[h]; for (const n of nm) if (t.includes(n)) t = t.replace(new RegExp(`^#define ${n} \\S+$`, 'm'), ''); for (const n of fn) if (new RegExp(`^EC_FN [^(]*\\b${n}\\(`, 'm').test(t)) t = t.split('\n').map(l => l[0] === '#' ? l : l.replace(new RegExp(`\\b${n}\\b`, 'g'), 'ec__' + n)).join('\n'); EC_[h] = t; } }
  const units = Object.keys(F).filter(n => /\.(?:c|cpp)$/.test(n)).sort((a, b) => (b === main) - (a === main) || a.localeCompare(b)), all = Object.values(F).join('\n');
  /* a .cpp that another file takes in is not compiled a second time */
  const inside = new Set(units.filter(n => n !== main && new RegExp(`#\\s*include\\s*"(?:[^"]*/)?${n.replace('.', '\\.')}"`).test(all)));
  const pre = {}; if (lang === 'cpp') for (const n of units) if (!inside.has(n)){ const h = intro(F[n]); if (h) pre[n] = h; }
  /* programs of a course (no containers or algorithms) are compiled as they are written, like a Debug build: an unset variable then really shows what lies in memory */
  const plain = !!trace || !/^[ \t]*#[ \t]*include[ \t]*[<"](?:bits\/stdc\+\+\.h|vector|algorithm|map|set|unordered_map|unordered_set|list|deque|queue|stack|array|bitset|valarray|regex|ranges|memory|functional|numeric|random|thread|future|atomic|complex|span|format|print)>/m.test(all);
  const data = Object.entries(files).filter(([n]) => !/\.(?:c|cpp|h|hpp)$/.test(n)).map(q => q[1]).join('').slice(0, 200000);
  return {files: F, ec: EC_, units: units.filter(n => !inside.has(n)), vmain, pre, plain, charp: /\bchar\s*\*/.test(all) && />>/.test(all), trace: !!trace, heap: !!trace && /\b(?:malloc|calloc|realloc)\s*\(/.test(all), std: EC_['ec.h'] === HEADERS['ec.h'], oem: !utf8(all, data), ...width(all), jump: /<c?setjmp(?:\.h)?>/.test(all), lang};
}

/* Errors that Visual C++ does not give: the program is changed a little and compiled again. Lines stay where they are.
   files, the compiler's words, the file → {files, notes} or null when there is nothing of this kind (any more) */
function mend(files, log, unit){
  const F = {...files}, notes = [], own = n => Object.prototype.hasOwnProperty.call(F, n), did = new Set(), ins = []; /* ins: [file, place, how many letters go, text] */
  const mask = s => s.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, m => m.replace(/[^\n]/g, ' ')), M = {}, get = n => M[n] || (M[n] = mask(F[n]));
  const at = (n, l, c) => { let i = 0; while (--l > 0){ i = F[n].indexOf('\n', i) + 1; if (!i) return 0; } return i + c - 1; };
  const close = (t, i, a, b) => { let d = 0; for (; i < t.length; i++){ if (t[i] === a) d++; else if (t[i] === b && --d === 0) return i; } return -1; };
  const warn = (n, l, c, s) => notes.push(`${n}:${l}:${c}: warning: ${s}`), once = k => !did.has(k) && did.add(k);
  const body = T => { for (const n in F){ if (!/\.(?:c|cpp|h|hpp)$/.test(n)) continue; const t = get(n), m = new RegExp(`\\b(?:class|struct)\\s+${T}\\b([^;{()]*)\\{`).exec(t); if (m){ const a = m.index + m[0].length, b = close(t, a - 1, '{', '}'); if (b > 0) return {n, t, a, b, up: (m[1].match(/[A-Za-z_]\w*/g) || []).filter(w => !/^(?:public|private|protected|virtual|final)$/.test(w))}; } } return null; };
  const start = (t, i) => { let k = i; while (k > 0 && !/[;{}]/.test(t[k - 1]) && !(t[k - 1] === ':' && t[k - 2] !== ':' && t[k] !== ':')) k--; while (/\s/.test(t[k])) k++; return k; };
  for (const m of log.matchAll(/^([\w.-]+):(\d+):(\d+): (error|note): (.*)$/gm)){
    const [, n, l, c] = m, msg = m[5]; if (!own(n)) continue; let q;
    /* A++ for a class that only has operator++() */
    if (m[4] === 'error' && (q = /^cannot (in|de)crement value of type '(?:const )?(?:class |struct )?(\w+)'/.exec(msg))){
      const op = q[1] === 'in' ? '++' : '--', go = (T, d) => { const B = body(T); if (!B || d > 5) return false; const r = new RegExp(`\\boperator\\s*\\${op[0]}\\s*\\${op[1]}\\s*\\(\\s*(?:void\\s*)?\\)`).exec(B.t.slice(B.a, B.b)); if (!r) return B.up.some(u => go(u, d + 1)); const e = B.a + r.index, k = start(B.t, e), ret = B.t.slice(k, e).replace(/\b(?:virtual|inline)\b/g, '').trim() || 'void'; if (!once(T + op)) return true; ins.push([B.n, k, 0, `${ret} operator${op}(int) { ${ret === 'void' ? '' : 'return '}operator${op}(); } `]); warn(n, l, c, `${T} only has operator${op}(), which is ${op}x. x${op} was run with it, as Visual C++ does; standard C++ wants operator${op}(int) too`); return true; }; go(q[2], 0); continue; }
    /* a loop variable used after its loop */
    if (m[4] === 'error' && (q = /^use of undeclared identifier '(\w+)'/.exec(msg))){
      const v = q[1], t = get(n), i = at(n, +l, +c); let d = 0, f = -1; const D = []; for (let k = i - 1; k >= 0; k--){ if (t[k] === '}') d++; else if (t[k] === '{'){ if (d === 0){ D.push(k); } else d--; } else if (d === 0 && t[k] === 'f' && /^for\b/.test(t.slice(k, k + 4)) && !/\w/.test(t[k - 1] || '')){ const r = /^for\s*\(\s*((?:unsigned\s+|const\s+)?(?:int|char|long|short|float|double|bool|size_t|unsigned))\s+([^;]*);/.exec(t.slice(k)); if (r && new RegExp(`(?:^|,)\\s*${v}\\s*(?:=|,|$)`).test(r[2])){ f = k; break; } } }
      if (f < 0) continue; const e = close(t, f + t.slice(f).indexOf('('), '(', ')'); if (i < e) continue; const r = /^(for\s*\(\s*)((?:unsigned\s+|const\s+)?\w+)(\s+)([^;]*);/.exec(t.slice(f)), pv = t.slice(0, f).trimEnd().slice(-1); if (!/[;{}:]/.test(pv)){ continue; } if (!once(n + f)) continue;
      const names = []; let dep = 0, cur = ''; for (const ch of r[4] + ','){ if (/[([{]/.test(ch)) dep++; if (/[)\]}]/.test(ch)) dep--; if (ch === ',' && !dep){ const w = /^\s*(\*?)\s*(\w+)/.exec(cur); if (w) names.push(w[1] + w[2]); cur = ''; } else cur += ch; }
      if (names.some(w => w[0] === '*')) continue; const p = f + r[1].length; ins.push([n, f, 0, `${r[2].replace('const ', '')} ${names.join(', ')}; `], [n, p, r[2].length + r[3].length, r[4].includes('=') ? '' : '']);
      warn(n, l, c, `${v} belongs to the for loop above and ends with it. It was kept alive here, as Visual C++ 6 did; write int ${v}; before the loop`); continue; }
    /* a value without a name handed to a function that takes "CTest &S" */
    let k = -1, arg = 0; if (m[4] === 'note' && (q = /^candidate (?:function|constructor)(?: .*)? not viable: expects an lvalue for (\d+)\w\w argument/.exec(msg))){ k = at(n, +l, +c); arg = +q[1]; } else if (m[4] === 'note' && /^passing argument to parameter/.test(msg)){ const t = get(n); let j = at(n, +l, +c), d = 0; arg = 1; for (; j > 0; j--){ if (t[j] === ')') d++; else if (t[j] === '(' && d-- === 0) break; else if (t[j] === ',' && !d) arg++; } k = j - 1; while (k > 0 && /\s/.test(t[k])) k--; } else continue;
    if (!/expects an lvalue/.test(msg) && !/non-const lvalue reference to type .* cannot bind to a (?:temporary|value)/.test(log)) continue;
    { const t = get(n), o = t.indexOf('(', k), isCall = t.slice(k, k + 30).match(/^operator\s*\(\s*\)/), po = isCall ? t.indexOf('(', o + 1) : o, e = close(t, po, '(', ')'), s0 = start(t, k); if (po < 0 || e < 0 || !once('&' + n + s0)) continue; const A = F[n].slice(po + 1, e).split(','), a = A[arg - 1], w = a && /^([\s\S]*?)&(\s*)(\w*)\s*$/.exec(a); if (!w || /\b(?:int|char|float|double|long|short|bool)\b/.test(w[1]) || A.some(x => /[<(=\[]/.test(x))) continue;
      const P = A.map((x, i) => { const y = /^([\s\S]*?)(\w+)?\s*$/.exec(x), nm = y[2] && /[\s&*]$/.test(y[1]) && y[1].trim() ? y[2] : ''; return {x, nm: nm || 'ec' + i, ty: nm ? y[1] : x + ' '}; }), head = F[n].slice(s0, po).replace(/\b(?:virtual|inline)\b/g, '').trim(), name = (/(operator[\s\S]*|~?\w+)$/.exec(head) || [''])[0], sig = P.map((z, i) => i === arg - 1 ? z.ty.replace(/&(\s*)$/, '&&$1') + z.nm : z.ty + z.nm).join(','), call = P.map(z => z.nm).join(', '), ret = head.slice(0, head.length - name.length).replace(/\bfriend\b/, '').trim(), tail = /^\)\s*const\b/.test(t.slice(e, e + 20)) ? ' const' : '';
      const inClass = (() => { let d = 0; for (let j = s0 - 1; j >= 0; j--){ if (t[j] === '}') d++; else if (t[j] === '{' && d-- === 0) return /\b(?:class|struct)\s+\w+[^;{}()]*$/.test(t.slice(0, j)); } return false; })();
      ins.push([n, s0, 0, ret ? `${inClass ? '' : `${F[n].slice(s0, e + 1)}; `}${head}(${sig})${tail} { ${ret === 'void' ? '' : 'return '}${name}(${call}); } ` : `${head}(${sig}) : ${head}(${call}) {} `]); warn(n, l, c, `${name.replace(/\s+/g, '')}(${w[0].trim()}) was given a value that has no name. It was let through, as Visual C++ does; standard C++ wants const ${w[0].trim()}`); }
  }
  if (!ins.length) return null; ins.sort((a, b) => b[1] - a[1] || b[2] - a[2]); for (const [n, p, k, s] of ins) F[n] = F[n].slice(0, p) + s + F[n].slice(p + k); return {files: F, notes};
}

/* =====================================================================  the compiler's worker  */
function compiler(self, mend, weave, segs){
  const P = self.postMessage.bind(self), text = b => new TextDecoder().decode(b); let api = null, lib = null, pch = null, pchOff = false; const done = new Map();
  const str = o => JSON.stringify(o);
  async function init(m){
    const A = m.assets; self.fetch = async u => { const n = String(u && u.url || u).split('/').pop(), b = A[n]; if (!b) throw new TypeError('There is no network here'); delete A[n]; return new Response(b, {headers: {'content-type': /wasm$/.test(n) ? 'application/wasm' : 'application/octet-stream', 'content-length': String(b.byteLength)}}); };
    const src = text(A['bundle.js']).replace(/import\.meta\.url/g, '"https://box.invalid/gen/bundle.js"')
      /* its files grow by one piece at a time and were copied whole for each: long ones are given room to grow */
      .replace(/const newData = new Uint8Array\(Math\.max\(this\.file\.data\.length, offset \+ contents\.length\)\);\s*newData\.set\(this\.file\.data\);/, `const n_ = Math.max(this.file.data.length, offset + contents.length), d_ = this.file.data; let newData; if (this.file.own_ === d_.buffer && d_.byteOffset === 0 && d_.buffer.byteLength >= n_) newData = new Uint8Array(d_.buffer, 0, n_); else { const b_ = new Uint8Array(n_ > 65536 ? n_ * 2 : Math.max(n_, 4096)); b_.set(d_); this.file.own_ = b_.buffer; newData = b_.subarray(0, n_); }`); if (A.pch) pch = new Uint8Array(A.pch); delete A.pch; delete A['bundle.js']; api = await import(URL.createObjectURL(new Blob([src], {type: 'text/javascript'}))); lib = {};
    for (const k in m.lib) lib[k] = new Uint8Array(await new Response(new Blob([m.lib[k]]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
  async function clang(args, files){ let s = ''; const D = new TextDecoder(); try { const out = await api.runClang(args, files, {stdout: () => {}, stderr: b => { if (b) s += D.decode(b, {stream: true}); }}); return {ok: true, out, s}; } catch (e){ if (e && e.code !== undefined || /Exited with status/.test(String(e))) return {ok: false, s}; return {ok: false, s: s + `\nThe compiler stopped: ${String(e && e.message || e).slice(0, 300)}`, sick: true}; } }
  async function build(m){
    const q = m.job, cpp = q.lang === 'cpp', tool = cpp ? 'clang++' : 'clang', EH = cpp ? ['-fwasm-exceptions', '-mllvm', '-wasm-use-legacy-eh=false'] : [], SJ = q.jump ? ['-mllvm', '-wasm-enable-sjlj', ...(cpp ? [] : ['-mllvm', '-wasm-use-legacy-eh=false'])] : [];
    /* <iostream> is read once and kept ready (pch): that is most of the time a small program takes */
    const early = cpp && q.plain && q.std && !q.heap && !pchOff, quick = u => early && pch && /^[ \t]*#[ \t]*include[ \t]*<iostream>/m.test(((q.pre || {})[u] || '') + q.files[u]);
    const C = [cpp ? '-std=gnu++20' : '-std=gnu17', ...(q.plain ? ['-O0', '-DEC_PLAIN', '-fsanitize=null', '-fno-sanitize-recover=null', '-fsanitize-minimal-runtime'] : ['-O1']), ...(cpp && (q.charp || early) ? ['-DEC_CHARP'] : []), ...(q.heap ? ['-DEC_MALLOC'] : []), '-Wall', '-Wno-return-mismatch', '-Wno-unknown-pragmas', '-fno-caret-diagnostics', '-fno-color-diagnostics', '-D_WASI_EMULATED_SIGNAL', '-D_WASI_EMULATED_PROCESS_CLOCKS', '-D_WASI_EMULATED_GETPID', '-D_WASI_EMULATED_MMAN', ...EH, ...SJ, '-I.', '-Iec'], TAKE = ['-include', 'ec/ec.h'], got = q.trace ? {S: [], V: [], T: [], F: [], part: 0} : null;
    lastEc = q.ec['ec.h']; const tree = {}; for (const n in q.files) tree[n] = q.files[n]; const ec = tree.ec = {}; for (const n in q.ec){ const S = n.split('/'); let d = ec; while (S.length > 1){ const k = S.shift(); d = d[k] = typeof d[k] === 'object' ? d[k] : {}; } d[S[0]] = q.ec[n]; }
    const heads = str([q.ec, Object.entries(q.files).filter(([n]) => !q.units.includes(n))]), objs = {}, L = []; let log = '', ok = true;
    for (const [i, u] of q.units.entries()){ const pre = (q.pre || {})[u] || '', key = str([C, heads, u, pre, q.files[u]]); let r = q.trace ? null : done.get(key), fast = quick(u); if (got) got.part = i; if (!r){ P({t: 'state', s: `Compiling ${u}…`}); const o = `o${i}.o`; let x, src = q.files, notes = []; for (let k = 0; k < 12; k++){ const T = {...tree, ...src}; if (pre) T[u] = `${pre}#line 1 "${u}"\n${src[u]}`; if (fast) T.ec = {...ec, 'all.h': ALL, 'all.pch': pch}; x = await clang([tool, ...C, ...(fast ? ['-include-pch', 'ec/all.pch'] : TAKE), ...(cpp && /\.c$/.test(u) ? ['-x', 'c++'] : []), ...(got ? ['-g', '-S', '-emit-llvm'] : ['-c']), u, '-o', got ? 'u.ll' : o], T); if (!x.ok && fast && /precompiled|PCH|\.pch/i.test(x.s)){ fast = false; pch = null; pchOff = true; k--; continue; } if (x.ok && got){ const s = x.s, w = weave(typeof x.out['u.ll'] === 'string' ? x.out['u.ll'] : text(x.out['u.ll']), src, got, segs); x = await clang([tool, ...EH, ...SJ, '-O0', '-Wno-override-module', '-c', 'u.ll', '-o', o], {'u.ll': w}); x.s = s + x.s; } if (x.ok || x.sick || !cpp) break; const f = mend(src, x.s, u); if (!f) break; src = f.files; notes = notes.concat(f.notes); } if (x.ok && pre) notes.unshift(`${u}:1:1: warning: there is no #include here, so ${pre.includes('using') ? '#include <iostream> and using namespace std; were' : '#include <iostream> was'} put in front. Write them yourself in a real project`); r = {ok: x.ok, s: x.ok ? notes.map(l => l + '\n').join('') + x.s : x.s, o: x.ok ? x.out[o].slice() : null}; if (x.sick) return {ok: false, text: log + x.s, sick: true}; if (r.ok && !got) done.set(key, r); if (done.size > 60) done.delete(done.keys().next().value); } log += r.s; if (!r.ok) ok = false; else { objs[`o${i}.o`] = r.o; L.push(`o${i}.o`); } }
    if (!ok) return {ok, text: log}; P({t: 'state', s: 'Linking…'});
    const x = await clang([tool, ...EH, ...SJ, ...L, ...(cpp ? ['-Leh', '-lunwind'] : []), ...(q.jump ? ['-lsetjmp'] : []), '-lc-printscan-long-double', '-lwasi-emulated-signal', '-lwasi-emulated-process-clocks', '-lwasi-emulated-getpid', '-lwasi-emulated-mman', '-Wl,--strip-debug', ...(q.plain ? ['-Wl,--wrap=__main_void'] : []), '-Wl,-z,stack-size=8388608', '-Wl,--stack-first', '-o', 'a.wasm'], {...objs, ...(cpp ? {eh: lib} : {})});
    if (x.ok && early && !pch) soon = C; return x.ok ? {ok: true, text: log, wasm: x.out['a.wasm'].slice(), trace: got} : {ok: false, text: log + x.s, link: true, sick: x.sick};
  }
  const ALL = '#include "ec.h"\n#include <iostream>\n'; let soon = null, lastEc = null;
  async function ready(){ const C = soon; soon = null; if (!C || pch || pchOff) return; const x = await clang(['clang++', ...C, '-Xclang', '-fno-pch-timestamp', '-x', 'c++-header', 'ec/all.h', '-o', 'all.pch'], {ec: {'ec.h': lastEc, 'all.h': ALL}}); if (!x.ok || !x.out['all.pch']){ pchOff = true; return; } pch = x.out['all.pch'].slice(); const b = pch.slice().buffer; P({t: 'pch', b}, [b]); }
  let line = Promise.resolve();
  self.onmessage = e => { const m = e.data; line = line.then(async () => { try { if (m.t === 'init'){ await init(m); P({t: 'warm'}); } else if (m.t === 'build'){ const t = performance.now(), r = await build(m); P({t: 'built', id: m.id, ms: performance.now() - t, ...r}, r.wasm ? [r.wasm.buffer] : []); await ready(); } } catch (x){ P({t: 'built', id: m.id || 0, ok: false, sick: true, text: 'The compiler could not start: ' + String(x && x.message || x).slice(0, 300)}); } }); };
}

/* =====================================================================  the worker in which the finished program runs  */
function machine(self, io, watch){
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
    /* bytes to text: UTF-8, or the letters of the Windows console (code page 437), where 205 is a double line and 1 a face */
    const HI = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0', LO = '\0☺☻♥♦♣♠\x07\b\t\n♂\f\r♫☼►◄↕‼¶§▬↨↑↓→\x1b∟↔▲▼'; let oem = d.oem === true; const part = [null, [], []];
    const text = (fd, b) => { let o = '', L = part[fd]; const drop = () => { for (const c of L) o += HI[c - 128]; L.length = 0; };
      for (const c of b){ if (c < 128){ if (L.length) drop(); o += c < 32 ? LO[c] : String.fromCharCode(c); continue; } if (oem){ o += HI[c - 128]; continue; }
        if (c >= 0xC0){ drop(); if (c < 0xC2 || c > 0xF4) o += HI[c - 128]; else L.push(c); continue; } if (!L.length){ o += HI[c - 128]; continue; } L.push(c); const n = L[0] < 0xE0 ? 2 : L[0] < 0xF0 ? 3 : 4; if (L.length < n) continue;
        if (L[0] === 0xCD && c >= 0xB9){ drop(); continue; } const t = dec.decode(new Uint8Array(L)); if (t.includes('\ufffd')) drop(); else { L.length = 0; o += t; } } return o; };
    /* values that only memory without a value has; the program is told about them when it ends */
    const BAD = [[-842150451, 'memory from new that was never given a value'], [-572662307, 'memory that was already deleted'], [-33686019, 'the place after the end of an array made with new'], [-858993460, 'a variable that was never given a value']], seen = new Map(), notes = new Set(); let tailOf = '';
    const look = t => { if (t.length > 60000 || seen.size > 3) return; const q = tailOf + t; for (const x of q.match(/-?\d{8,10}(?!\d)/g) || []) for (const [v] of BAD) if (!seen.has(v) && Math.abs(Math.abs(+x) + v) < 1e6) seen.set(v, x); /* also garbage that was counted with: garbage + 10 */ tailOf = q.slice(-10); };
    const say = (fd, b) => { const t = text(fd, b); if (t){ track(t); look(t); io.write(t, fd === 2 ? 'err' : 'out'); } if (io.dead) throw EXIT; };
    /* ---------- the keyboard */
    let buf = new Uint8Array(0), end = false, raw = 0; const soft = f => { const r = f(); return r && r.then ? r : r; };
    const give = (p, n, nw) => { const v = iov(p, n); let k = 0; for (const [a, l] of v){ const m = Math.min(l, buf.length); U().set(buf.subarray(0, m), a); buf = buf.subarray(m); k += m; if (!buf.length) break; } V().setUint32(nw, k, true); return 0; };
    function stdin(p, n, nw){
      if (buf.length) return give(p, n, nw); if (end){ end = false; V().setUint32(nw, 0, true); return 0; }
      if (raw & 1){ const got = k => { if (k === null){ end = true; return stdin(p, n, nw); } const t = io.ansi(k); buf = enc.encode(t); if (!(raw & 2)) io.write(t === '\x7f' ? '\b \b' : t, 'in'); return give(p, n, nw); }; if ((raw & 4 || fds[0].nb) && !io.hit()){ if (raw & 4){ V().setUint32(nw, 0, true); return 0; } return 6; } const k = io.key(true); return k && k.then ? k.then(got) : got(k); }
      if (fds[0].nb && !io.ready()) return 6; const got = l => { if (l === null){ end = true; return stdin(p, n, nw); } if (/[^\x00-\x7f]/.test(l)) oem = false; track(l + '\n'); buf = enc.encode(l + '\n'); return give(p, n, nw); }; const l = io.line(); return l && l.then ? l.then(got) : got(l);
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
    const G = {key: () => io.code(), kbhit: () => io.kbhit(), unkey: c => io.back(c), sleep: ms => io.sleep(Math.max(0, ms)), down: k => io.down(k) ? 1 : 0, beep: (f, ms) => { io.flush(); io.post({t: 'beep', f, ms}); return io.sleep(Math.min(5000, Math.max(0, ms))); }, raw: f => { raw = f; if (f & 1) io.keys(); }, pos: () => cr << 16 | cc & 0xFFFF, ms: () => Math.round(wait ? performance.now() - C0 : (still += 1)) | 0, note: k => { notes.add(k); }, heap: (p, n) => { if (TR) TR.heap(p, n); }, t_enter: f => TR.enter(f), t_leave: f => TR.leave(f), t_var: (v, a, k) => TR.var(v, a, k), t_glob: (v, a) => TR.glob(v, a), t_line: i => { if (!full) TR.line(i); }};
    /* a trace: every step is a picture of the memory; what is printed goes between them, in order */
    let TR = null, full = false, items = [], big = 0, sent = 0, was = ''; if (d.trace){ const post = () => { if (!items.length) return; const s = JSON.stringify(items); items = []; big = 0; sent = performance.now(); io.post({t: 'trace', d: s}); }, add = (x, n) => { items.push(x); big += n; if (big > 300000 || items.length > 1 && performance.now() - sent > 120) post(); };
      io.post({t: 'trace', d: JSON.stringify([['new', d.trace.S.map(s => [s.f, s.l, s.l2, s.c, s.e, s.x, s.k]), d.trace.F.map(f => f.n)]])}); io.tap = (s, k) => s === undefined ? post() : add(['o', s, k], s.length);
      TR = watch(d.trace, () => mem, p => { if (!p){ full = true; throw EXIT; } const i = p.i; delete p.i; const s = JSON.stringify(p); if (s === was) add(['s', i], 20); else { was = s; add(['s', i, p], s.length); } }, d.limit); }
    const PAUSE = {fd_read: 1, poll_oneoff: 1, key: 1, kbhit: 1, sleep: 1, beep: 1}, t = performance.now(); let ok = true, msg = '', trap = '';
    try {
      const mod = await WebAssembly.compile(d.wasm), imp = {}; for (const i of WebAssembly.Module.imports(mod)){ const S = i.module === 'ec' ? G : W, f = S[i.name] || (() => 52); (imp[i.module] = imp[i.module] || {})[i.name] = wait && PAUSE[i.name] ? new WebAssembly.Suspending(f) : f; }
      const x = await WebAssembly.instantiate(mod, imp); mem = x.exports.memory; U().fill(0xCC, 1024, Math.min(8388608, mem.buffer.byteLength)); /* the stack before anything is on it */ io.post({t: 'state', s: 'Running…'}); if (wait) await WebAssembly.promising(x.exports._start)(); else x.exports._start();
    } catch (x){
      if (x === HALT) return; if (x !== EXIT && !(x && x.exit)){ ok = false; code = 1; trap = String(x && x.message || x); const at = (String(x && x.stack || '').match(/wasm-function\[\d+\]|at (?:async )?([\w:~<>*, .&]+?)(?:\(.*?\))? \(wasm/g) || []).map(q => /at (?:async )?(?:a\.wasm\.)?([\w:~]+)/.exec(q)).filter(Boolean).map(q => q[1]).find(q => !/^(?:_start|__(?!original_main|main_argc_argv)|std::|abort|operator|dl|free|memcpy)/.test(q) && q !== 'wasm');
        const o = x instanceof WebAssembly.CompileError ? 'This browser is too old to run the compiled program. Update it, or tap “on this device” above to run on godbolt.org.' : /out of bounds|unaligned/i.test(trap) ? 'The program used memory that is not its own: an index outside an array, or a pointer that points nowhere (segmentation fault).' : /divide by zero|remainder by zero/i.test(trap) ? 'A whole number was divided by zero.' : /unreachable/i.test(trap) ? 'The program stopped itself (abort, a failed assert, or a function that should return a value and does not).' : /Maximum call stack|stack/i.test(trap) ? 'A function called itself too many times (stack overflow).' : x instanceof WebAssembly.Exception || typeof WebAssembly.Exception === 'function' && x instanceof WebAssembly.Exception ? 'An exception was thrown and nothing caught it: there is a throw without a matching catch.' : /memory/i.test(trap) ? 'The program ran out of memory.' : 'The program stopped: ' + trap; msg = o + (at ? ` It happened in ${at === '__original_main' || at === '__main_void' || at === '__main_argc_argv' ? 'main' : at}().` : '') + '\n'; }
    }
    if (TR && full) msg = `The trace stops here, after ${d.limit} steps. Use smaller numbers in the loops, or Run.\n`; if (io.dead) return; if (msg) io.write((cc ? '\n' : '') + msg, 'err'); if (notes.has(3)) ok = false;
    const say2 = [...BAD.filter(q => seen.has(q[0])).map(q => `${seen.get(q[0])} is garbage: ${q[1]}. In a trace, write ?`), ...['The same memory was deleted twice. Visual C++ stops there with “Debug Assertion Failed”.', 'delete was used on a pointer that is not the start of something made with new. Visual C++ stops there with “Debug Assertion Failed”.', 'The program wrote past the end of an array made with new. Visual C++ reports “heap corruption detected” at the delete.'].filter((q, i) => notes.has(i))];
    if (say2.length) io.write((cc && !msg ? '\n' : '') + say2.join('\n') + '\n', 'hint'); io.flush(); let k = 0; for (const [n, f] of FS){ if (k > 20 || f.n > 200000) continue; let s2; try { s2 = new TextDecoder('utf-8', {fatal: true}).decode(f.b.subarray(0, f.n)); } catch (x){ continue; } if (old.get(n) !== s2 && !s2.includes('\0')){ k++; io.post({t: 'file', name: n, s: s2}); } }
    io.post({t: 'end', ok, code, ms: Math.max(0, performance.now() - t - io.idle()), at: null, bad: !ok});
  };
}

/* =====================================================================  getting the compiler (on the page)  */
let kept = null;
/* <iostream> as the compiler left it ready the last time. Another ec.h or another compiler makes it again */
const pchName = () => { let h = 7; for (const c of HEADERS['ec.h']) h = h * 31 + c.charCodeAt(0) | 0; return `${URL0}pch-1-${(h >>> 0).toString(36)}`; };
async function keep(b){ if (typeof caches === 'undefined' || !(b instanceof ArrayBuffer) || b.byteLength > 4e7) return; try { const box = await caches.open('ec-cxx-' + VER), u = pchName(); for (const k of await box.keys()) if (/\/pch-1-/.test(k.url) && k.url !== u) await box.delete(k); await box.put(u, new Response(b, {headers: {'content-type': 'application/octet-stream'}})); } catch (e){} }
async function load(tell){
  const box = await (typeof caches === 'undefined' ? Promise.resolve(null) : caches.open('ec-cxx-' + VER).catch(() => null)), out = {}; let got = 0, last = 0;
  for (const [n, [, sum]] of Object.entries(ASSETS)){
    const u = URL0 + n; let r = box && await box.match(u).catch(() => null), b = r && await r.arrayBuffer().catch(() => null);
    if (!b){ r = await fetch(u, {credentials: 'omit', referrerPolicy: 'no-referrer'}); if (!r.ok) throw new Error('load'); const L = [], R = r.body.getReader(); let size = 0; for (;;){ const {done, value} = await R.read(); if (done) break; L.push(value); size += value.length; if (size > 1.2e8) throw new Error('load'); if (Date.now() - last > 200){ last = Date.now(); tell(`Getting the C++ compiler… ${Math.min(99, Math.round((got + size) / TOTAL * 100))}%`); } }
      b = await new Blob(L).arrayBuffer(); if (root.crypto && crypto.subtle){ const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join(''); if (h !== sum) throw new Error('The compiler that arrived is not the expected one, so it was not used'); }
      if (box) await box.put(u, new Response(b.slice(0), {headers: {'content-type': 'application/octet-stream'}})).catch(() => {}); }
    got += b.byteLength; out[n] = b; }
  if (box){ const r = await box.match(pchName()).catch(() => null), b = r && await r.arrayBuffer().catch(() => null); if (b && b.byteLength > 1e6) out.pch = b; }
  if (typeof caches !== 'undefined') caches.keys().then(K => K.filter(k => k.startsWith('ec-cxx-') && k !== 'ec-cxx-' + VER).forEach(k => caches.delete(k))).catch(() => {});
  if (!kept){ if (!root.EC.cxxlib) await new Promise((ok, no) => { const s = document.createElement('script'), me = [...document.scripts].find(q => /codecc\.js/.test(q.src)); s.src = 'vendor/cxx/lib.js' + (me && /\?.*/.exec(me.src) || [''])[0]; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.append(s); }); kept = {}; for (const k in root.EC.cxxlib) kept[k] = Uint8Array.from(atob(root.EC.cxxlib[k]), c => c.charCodeAt(0)); root.EC.cxxlib = null; }
  return {assets: out, lib: kept};
}
const X = {VER, URL0, HEADERS, prepare, tidy, intro, mend, compiler, machine, load, keep, ASSETS};
if (typeof module !== 'undefined' && module.exports) module.exports = X; else root.EC.codecc = X;
})(typeof window !== 'undefined' ? window : globalThis);
