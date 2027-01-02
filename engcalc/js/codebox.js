/* The closed box in which Python and JavaScript programs run.
   The code runs in a worker, inside a sandboxed frame with no origin of its own: it cannot see this page, its storage, cookies or files,
   and the frame's rules close the network (only the Python runtime itself may be fetched). An endless loop stops with Stop, by itself after
   LIMIT.seconds, or when it prints too much; the page stays usable all the time.
   EC.codebox(on) → {run({lang, files, main}), answer(text), stop(), check(lang, name, text), busy}
   on = {out(text, kind), img(src), ask(prompt, key), keys(), beep(f, ms), file(name, text), built(ok, text), state(text), end({ok, code, ms, at, why})} */
(function(){
'use strict';
const EC = window.EC, X = EC.coderun, PY = 'https://cdn.jsdelivr.net/pyodide/v0.29.4/full/';

/* ---------- inside the worker: shared by both languages ---------- */
function common(self, LIM){
  let skip = 0, sent = 0, spent = 0, posts = 0, buf = '', kind = 'out', last = 0, dead = false; const P = self.postMessage.bind(self); for (let o = self; o; o = Object.getPrototypeOf(o)) if (Object.prototype.hasOwnProperty.call(o, 'postMessage')) try { delete o.postMessage; } catch (e){} /* only this box talks to the page */
  const now = () => performance.now();
  const io = {
    start(n){ skip = n; sent = spent = 0; posts = 0; buf = ''; dead = false; },
    tap: null, flush(){ if (io.tap) io.tap(); if (buf){ P({t: 'out', s: buf, k: kind, n: sent}); buf = ''; } last = now(); },
    write(s, k){ if (dead || !s) return; s = String(s); if (io.tap){ spent += s.length; if (spent > LIM){ io.flush(); dead = true; P({t: 'flood'}); return; } return io.tap(s, k); } sent += s.length; spent += s.length; if (skip >= s.length){ skip -= s.length; return; } if (skip){ s = s.slice(skip); skip = 0; } if (spent > LIM){ io.flush(); dead = true; P({t: 'flood'}); return; } if (k !== kind){ io.flush(); kind = k; } buf += s; if (posts < 300 || now() - last > 40 || buf.length > 8000){ posts++; io.flush(); } },
    img(b){ if (dead) return; sent++; if (skip){ skip--; return; } io.flush(); P({t: 'img', b, n: sent}); },
    ask(p){ if (dead) return; io.flush(); P({t: 'ask', p: String(p), n: sent}); dead = true; }, get dead(){ return dead; }, revive(){ dead = false; }, post: P
  };
  /* ---------- the keyboard. inputs: what was typed so far, a line each; "\0ArrowUp" is one key and "\4" the end of the input.
     Where the program can wait, line(), code(), sleep() … give a promise; elsewhere halt() ends this run, and it is started again with one input more. */
  let I = [], k = 0, W = false, halt = null, q = [], codes = [], want = null, held = new Set(), told = false, lastYield = 0, lastAlive = 0, idle = 0; const EOT = '\u0004';
  const WIN = {Enter: [13], Backspace: [8], Tab: [9], Escape: [27], ArrowUp: [224, 72], ArrowDown: [224, 80], ArrowLeft: [224, 75], ArrowRight: [224, 77], Home: [224, 71], End: [224, 79], PageUp: [224, 73], PageDown: [224, 81], Insert: [224, 82], Delete: [224, 83]}, ANSI = {Enter: '\n', Backspace: '\x7f', Tab: '\t', Escape: '\x1b', ArrowUp: '\x1b[A', ArrowDown: '\x1b[B', ArrowRight: '\x1b[C', ArrowLeft: '\x1b[D', Home: '\x1b[H', End: '\x1b[F', PageUp: '\x1b[5~', PageDown: '\x1b[6~', Insert: '\x1b[2~', Delete: '\x1b[3~'}; for (let i = 1; i <= 10; i++) WIN['F' + i] = [0, 58 + i];
  const win = x => WIN[x] || (x.length > 1 && /^\^[a-z]$/.test(x) ? [x.charCodeAt(1) & 31] : [...new TextEncoder().encode(x)]), breathe = () => { if (!W) return; spent = 0; if (now() - lastAlive > 1000){ lastAlive = now(); P({t: 'alive'}); } }, pause = f => { const t = now(); return new Promise(ok => { want = v => { want = null; idle += now() - t; ok(v); }; if (f) f(); }); };
  Object.assign(io, {
    begin(inputs, wait, h){ I = inputs.slice(); k = 0; W = wait; halt = h; q = []; codes = []; want = null; held.clear(); told = false; idle = 0; }, idle: () => idle, replaying: () => !W && k < I.length,
    heard(d){ if (d.t === 'answer'){ if (want && want.line !== false){ const f = want; f(d.s); } return true; } if (d.t !== 'key') return false; if (d.up){ held.delete(d.vk); return true; } held.add(d.vk); if (!d.key) return true; if (want && want.line === false){ const f = want; f(d.key); } else if (q.length < 64) q.push(d.key); return true; },
    ready: () => k < I.length && I[k][0] !== '\0', hit: () => codes.length > 0 || q.length > 0, down: v => held.has(v), back: c => { codes.unshift(c); }, keys(){ if (!told){ told = true; P({t: 'keys'}); } },
    ansi: x => ANSI[x] || (x.length > 1 && x[0] === '^' ? String.fromCharCode(x.charCodeAt(1) & 31) : x),
    line(){ const f = v => { if (v === EOT) return null; io.write(v + '\n', 'in'); return v; }; if (io.ready()) return f(I[k++]); if (!W){ io.ask(''); return halt(); } breathe(); q = []; codes = []; return pause(() => { io.ask(''); io.revive(); }).then(f); },
    /* one key by its name */
    key(){ if (q.length) return q.shift(); if (k < I.length){ if (I[k][0] === '\0') return I[k++].slice(1); if (I[k] === EOT){ k++; return null; } const c = [...I[k]]; if (!c.length){ k++; return 'Enter'; } I[k] = c.slice(1).join(''); return c[0]; } if (!W){ io.flush(); P({t: 'ask', p: '', n: sent, key: true}); dead = true; return halt(); } io.keys(); io.flush(); breathe(); const p = pause(); want.line = false; return p; },
    code(){ if (codes.length) return codes.shift(); const f = x => { if (x === null) return -1; codes.push(...win(x)); return codes.shift(); }, v = io.key(); return v && v.then ? v.then(f) : typeof v === 'string' || v === null ? f(v) : v; },
    kbhit(){ if (io.hit() || k < I.length) return 1; if (!W){ io.write('\nThis program watches the keyboard while it runs, and this browser cannot do that. Use a new Chrome or Edge (version 137 or later).\n', 'err'); io.flush(); P({t: 'end', ok: false, code: 1, ms: 0, at: null}); dead = true; return halt(); } io.keys(); const t = now(); if (t - lastYield < 3) return 0; lastYield = t; if (t - last > 15) io.flush(); breathe(); return new Promise(ok => setTimeout(() => ok(io.hit() ? 1 : 0), 0)); },
    sleep(ms){ io.flush(); if (!W){ if (k < I.length || skip > 0) return 0; const t = now(); while (now() - t < Math.min(ms, 20000)); return 0; } breathe(); return new Promise(ok => setTimeout(() => ok(0), Math.min(ms, 2e9))); },
    /* a key, or the time is up: true for a key */
    either(ms){ if (!W) return io.kbhit(); io.keys(); io.flush(); breathe(); return new Promise(ok => { const t = ms < 2e9 ? setTimeout(() => { want = null; ok(false); }, ms) : 0; want = x => { want = null; clearTimeout(t); q.unshift(x); ok(true); }; want.line = false; }); }
  });
  return io;
}

/* ---------- JavaScript ---------- */
function jsWorker(self, io){
  const show = (v, d, seen) => { const t = typeof v; if (t === 'string') return d ? JSON.stringify(v) : v; if (v === null || t === 'undefined' || t === 'number' || t === 'boolean' || t === 'symbol') return Object.is(v, -0) ? '-0' : String(v); if (t === 'bigint') return v + 'n'; if (t === 'function') return `[${/^class\b/.test(Function.prototype.toString.call(v)) ? 'class' : 'Function'} ${v.name || 'anonymous'}]`;
    if (v instanceof Error) return d ? `[${v.name}: ${v.message}]` : where(v).text; if (v instanceof Date) return isNaN(v) ? 'Invalid Date' : v.toISOString(); if (v instanceof RegExp) return String(v); if (v instanceof Promise) return 'Promise {…}'; if (seen.includes(v)) return '[Circular]'; if (d > 3) return Array.isArray(v) ? '[Array]' : '[Object]'; const S = seen.concat([v]), cut = (L, n) => L.length > n ? L.slice(0, n).concat(`… ${L.length - n} more`) : L, wrap = (a, L, b) => { if (!L.length) return a + b; const one = `${a}${a.endsWith('[') ? '' : ' '}${L.join(', ')}${b === ']' ? '' : ' '}${b}`; return one.length <= 76 && !one.includes('\n') ? one : `${a}\n${L.map(x => '  ' + x.replace(/\n/g, '\n  ')).join(',\n')}\n${b}`; };
    if (Array.isArray(v) || ArrayBuffer.isView(v)) return wrap((Array.isArray(v) ? '' : v.constructor.name + ' ') + '[', cut(Array.from(v.length > 200 ? v.slice(0, 200) : v, x => show(x, d + 1, S)), 100).concat(v.length > 200 ? [`… ${v.length} in all`] : []), ']'); if (v instanceof Map) return wrap(`Map(${v.size}) {`, cut([...v].map(([a, b]) => `${show(a, d + 1, S)} => ${show(b, d + 1, S)}`), 100), '}'); if (v instanceof Set) return wrap(`Set(${v.size}) {`, cut([...v].map(x => show(x, d + 1, S)), 100), '}');
    const n = v.constructor && v.constructor.name; return wrap((n && n !== 'Object' ? n + ' ' : '') + '{', cut(Object.keys(v).map(k => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${show(v[k], d + 1, S)}`), 100), '}'); };
  const line = a => { a = [...a]; if (typeof a[0] === 'string' && /%[sdifoOj]/.test(a[0]) && a.length > 1){ const f = a.shift(); a.unshift(f.replace(/%([sdifoOj%])/g, (m, c) => c === '%' ? '%' : a.length ? c === 'd' || c === 'i' ? String(c === 'i' ? parseInt(a.shift(), 10) : Number(a.shift())) : c === 'f' ? String(parseFloat(a.shift())) : show(a.shift(), c === 's' ? 0 : 1, []) : m)); } return pad + a.map(x => show(x, 0, [])).join(' ').replace(/\n/g, '\n' + pad) + '\n'; };
  /* the place of an error in the project; each file is wrapped, which moves its lines down by two */
  const where = e => { const st = String(e && e.stack || ''), m = /([\w-]+\.js):(\d+):(\d+)/.exec(st), L = st.split('\n').map(l => { const q = /([\w-]+\.js):(\d+):(\d+)/.exec(l); if (!q) return ''; const f = /at (?:async )?([\w$.<> ]+) \(/.exec(l); return `    at ${f && !/eval|anonymous/.test(f[1]) ? f[1] + ' ' : ''}${q[1]}:${q[2] - 2}`; }).filter(Boolean); return {text: `${e && e.name || 'Error'}: ${e && e.message !== undefined ? e.message : show(e, 0, [])}${L.length ? '\n' + [...new Set(L)].slice(0, 6).join('\n') : ''}`, at: m && {file: m[1], line: m[2] - 2}}; };
  let pad = ''; const T0 = {}, N = {}, C = {}; const log = k => (...a) => io.write(line(a), k);
  Object.assign(C, {log: log('out'), info: log('out'), debug: log('out'), warn: log('err'), error: log('err'), dir: v => io.write(show(v, 1, []) + '\n', 'out'), trace: log('out'), assert: (c, ...a) => { if (!c) io.write('Assertion failed' + (a.length ? ': ' + line(a) : '\n'), 'err'); }, group: (...a) => { if (a.length) C.log(...a); pad += '  '; }, groupEnd: () => { pad = pad.slice(2); }, groupCollapsed: (...a) => C.group(...a), clear(){ io.write('\x1b[H\x1b[2J', 'out'); }, time: (n = 'default') => { T0[n] = performance.now(); }, timeEnd: (n = 'default') => io.write(`${n}: ${(performance.now() - (T0[n] || 0)).toFixed(2)} ms\n`, 'out'), count: (n = 'default') => { N[n] = (N[n] || 0) + 1; io.write(`${n}: ${N[n]}\n`, 'out'); },
    table: v => { const R = Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.entries(v || {}), K = [...new Set(R.flatMap(([, x]) => x && typeof x === 'object' ? Object.keys(x) : ['Values']))], M = [['', ...K], ...R.map(([i, x]) => [String(i), ...K.map(k => { const y = x && typeof x === 'object' ? x[k] : k === 'Values' ? x : undefined; return y === undefined ? '' : show(y, 1, []); })])], W = M[0].map((_, c) => Math.max(...M.map(r => String(r[c]).length))); io.write(M.map((r, i) => r.map((c, k) => String(c).padEnd(W[k])).join('  ').trimEnd() + (i ? '' : '\n' + W.map(w => '-'.repeat(w)).join('  '))).join('\n') + '\n', 'out'); }});
  self.onmessage = async e => {
    const {files, main, inputs, skip, seed} = e.data, HALT = {halt: 1}, late = []; let r = seed >>> 0, k = 0, open = 0, wake = null, bad = null; io.start(skip);
    Math.random = () => { r = r + 0x6D2B79F5 | 0; let t = Math.imul(r ^ r >>> 15, 1 | r); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    self.console = C; self.alert = (m = '') => io.write(show(m, 0, []) + '\n', 'out'); self.confirm = m => /^\s*(y|yes|ok|true|1)\s*$/i.test(self.prompt(`${m} (y/n) `)); self.prompt = (m = '', d) => { io.write(m === '' ? '' : String(m).replace(/\s*$/, ' '), 'out'); if (k < inputs.length){ const s = inputs[k++]; io.write(s + '\n', 'in'); return s === '' && d !== undefined ? String(d) : s; } io.ask(m); throw HALT; };
    // the program is over when the last timer is
    const st = self.setTimeout.bind(self), ct = self.clearTimeout.bind(self), si = self.setInterval.bind(self), ci = self.clearInterval.bind(self), live = new Set(), done = () => { if (!live.size && !open && wake) wake(); }, fail = x => { if (!bad) bad = x; live.clear(); open = 0; done(); };
    const call = (f, a) => { try { const q = typeof f === 'function' ? f(...a) : (0, eval)(String(f)); if (q && typeof q.then === 'function') q.then(null, fail); } catch (x){ fail(x); } };
    self.setTimeout = (f, ms, ...a) => { const id = st(() => { if (bad) return; call(f, a); live.delete(id); st(done, 0); }, ms); live.add(id); return id; }; self.setInterval = (f, ms, ...a) => { const id = si(() => bad || call(f, a), ms); live.add(id); return id; }; self.clearTimeout = self.clearInterval = id => { ct(id); ci(id); live.delete(id); st(done, 0); };
    self.addEventListener('unhandledrejection', x => { x.preventDefault(); fail(x.reason); });
    const mods = {}, A = Object.getPrototypeOf(async function(){}).constructor, wrap = (n, F) => new F('require', 'module', 'exports', files[n] + `\n//# sourceURL=${n}`);
    const need = q => { const n = String(q).replace(/^\.\//, ''), f = [n, n + '.js', n + '.json'].find(x => Object.prototype.hasOwnProperty.call(files, x)); if (!f) throw new Error(`There is no file "${n}" in this project`); if (/\.json$/.test(f)) return JSON.parse(files[f]); if (!mods[f]){ mods[f] = {exports: {}}; wrap(f, Function)(need, mods[f], mods[f].exports); } return mods[f].exports; };
    self.readFile = n => { if (!Object.prototype.hasOwnProperty.call(files, n)) throw new Error(`There is no file "${n}" in this project`); return files[n]; };
    const t = performance.now(); let at = null, ok = true;
    try { const m = {exports: {}}; await wrap(main, A)(need, m, m.exports); st(done, 0); await new Promise(f => { wake = f; }); if (bad) throw bad; }
    catch (x){ if (x === HALT || io.dead) return; ok = false; const w = where(x); at = w.at; let s = w.text; if (x instanceof SyntaxError && /import statement|Unexpected token 'export'|import call/i.test(s)) s += '\nIn this box a file is taken in with  const x = require("./file.js")  and given out with  module.exports = x'; io.write(s + '\n', 'err'); }
    io.flush(); io.post({t: 'end', ok, code: ok ? 0 : 1, ms: performance.now() - t, at});
  };
}

/* ---------- Python ---------- */
const PYSET = `
import sys, io, os, types, traceback, builtins, random, linecache, time, importlib
import _jsbox
class _Out(io.TextIOBase):
    encoding = 'utf-8'
    def __init__(s, k): s.k = k
    def writable(s): return True
    def write(s, t):
        if not isinstance(t, str): raise TypeError('write() argument must be str, not ' + type(t).__name__)
        _jsbox.write(t, s.k); return len(t)
    def flush(s): pass
class _Halt(BaseException): pass
class _In(io.TextIOBase):
    encoding = 'utf-8'
    def readable(s): return True
    def readline(s, n=-1): return _line('') + '\\n'
    def read(s, n=-1): raise OSError('Read the input line by line here, with input()')
def _await(v): return _wait(v) if hasattr(v, 'then') else v
def _line(p):
    v = _await(_jsbox.line())
    if v is None: raise _Halt()
    if v == '\\x04': raise EOFError('The input has ended')
    return v
try:
    from pyodide.ffi import run_sync as _rs, can_run_sync as _cr
    _wait = lambda p: _rs(p)
except ImportError: _wait = None
def _can():
    try: return bool(_wait is not None and _cr())
    except Exception: return False
def _input(prompt=''):
    p = str(prompt)
    if p: _jsbox.write(p, 'out')
    return _line(p)
def _nap(s):
    if s < 0: raise ValueError('sleep length must be non-negative')
    _await(_jsbox.sleep(s * 1000))
def _code():
    v = _await(_jsbox.code())
    if v is None: raise _Halt()
    if v < 0: raise EOFError('The input has ended')
    return int(v)
def _hit():
    v = _await(_jsbox.kbhit())
    if v is None: raise _Halt()
    return bool(v)
_SGR = [0, 4, 2, 6, 1, 5, 3, 7]
def _system(cmd):
    c = str(cmd).strip().lower(); w = c.split()[0] if c else ''
    if w in ('cls', 'clear', 'reset'): _jsbox.write('\\x1b[H\\x1b[2J', 'out')
    elif w == 'pause':
        _jsbox.write('Press any key to continue . . . ', 'out')
        if _code() in (0, 224): _code()
        _jsbox.write('\\n', 'out')
    elif w == 'color' and len(c.split()) > 1:
        try: a = int(c.split()[1], 16)
        except ValueError: return 1
        _jsbox.write('\\x1b[0;%dm' % ((90 if a & 8 else 30) + _SGR[a & 7]) + ('\\x1b[%dm' % ((100 if a & 128 else 40) + _SGR[a >> 4 & 7]) if a & 0xF0 else ''), 'out')
    elif w in ('timeout', 'sleep'):
        n = [x for x in c.replace('/t', ' ').split() if x.replace('.', '', 1).isdigit()]
        if n: _nap(float(n[0]))
    elif w in ('title', 'mode', 'chcp', 'stty', ''): pass
    else:
        _jsbox.write('os.system("%s"): there is no such command here\\n' % cmd, 'err'); return 1
    return 0
def _mods(names):
    def mod(n, **k):
        if n + '.py' in names: return
        m = types.ModuleType(n); m.__dict__.update(k); sys.modules[n] = m
    def getche():
        c = _code()
        if c not in (0, 224): _jsbox.write('\\n' if c == 13 else chr(c), 'out')
        return bytes([c])
    mod('msvcrt', getch=lambda: bytes([_code()]), getwch=lambda: chr(_code()), getche=getche, getwche=lambda: getche().decode('latin-1'), kbhit=_hit, putch=lambda b: _jsbox.write(b.decode('latin-1'), 'out'), putwch=lambda t: _jsbox.write(t, 'out'), ungetch=lambda b: _jsbox.back(b[0]))
    N = ['BLACK', 'RED', 'GREEN', 'YELLOW', 'BLUE', 'MAGENTA', 'CYAN', 'WHITE']
    def pal(b): return types.SimpleNamespace(**{n: '\\x1b[%dm' % (b + i) for i, n in enumerate(N)}, **{'LIGHT' + n + '_EX': '\\x1b[%dm' % (b + 60 + i) for i, n in enumerate(N)}, RESET='\\x1b[%dm' % (b + 9))
    no = lambda *a, **k: None
    mod('colorama', Fore=pal(30), Back=pal(40), Style=types.SimpleNamespace(BRIGHT='\\x1b[1m', DIM='\\x1b[2m', NORMAL='\\x1b[22m', RESET_ALL='\\x1b[0m'), Cursor=types.SimpleNamespace(UP=lambda n=1: '\\x1b[%dA' % n, DOWN=lambda n=1: '\\x1b[%dB' % n, FORWARD=lambda n=1: '\\x1b[%dC' % n, BACK=lambda n=1: '\\x1b[%dD' % n, POS=lambda x=1, y=1: '\\x1b[%d;%dH' % (y, x)), init=no, deinit=no, reinit=no, just_fix_windows_console=no)
    T = {'black': 30, 'grey': 30, 'red': 31, 'green': 32, 'yellow': 33, 'blue': 34, 'magenta': 35, 'cyan': 36, 'white': 37}; A = {'bold': 1, 'dark': 2, 'underline': 4, 'reverse': 7}
    def colored(text, color=None, on_color=None, attrs=None, **k):
        p = ([str(T.get(color, 37))] if color else []) + ([str(T.get(on_color.replace('on_', ''), 40) + 10)] if on_color else []) + [str(A.get(a, 1)) for a in attrs or []]
        return '\\x1b[%sm%s\\x1b[0m' % (';'.join(p), text) if p else str(text)
    mod('termcolor', colored=colored, cprint=lambda t, c=None, o=None, attrs=None, **k: print(colored(t, c, o, attrs), **k))
    VK = {'left': 37, 'up': 38, 'right': 39, 'down': 40, 'space': 32, 'enter': 13, 'esc': 27, 'escape': 27, 'shift': 16, 'ctrl': 17, 'tab': 9, 'backspace': 8}
    def pressed(n):
        n = str(n).lower(); _await(_jsbox.kbhit()); return bool(_jsbox.down(VK.get(n, ord(n[0].upper()) if n else 0)))
    def rkey(*a, **k):
        v = _await(_jsbox.key())
        if v is None: raise _Halt()
        return {'ArrowLeft': 'left', 'ArrowRight': 'right', 'ArrowUp': 'up', 'ArrowDown': 'down', ' ': 'space', 'Escape': 'esc'}.get(v, v.lower() if len(v) > 1 else v)
    def wait(n=None):
        while rkey() != str(n).lower() and n is not None: pass
    mod('keyboard', is_pressed=pressed, read_key=rkey, wait=wait)
def _plots():
    import base64, matplotlib
    matplotlib.use('agg')
    import matplotlib.pyplot as plt
    def show(*a, **k):
        for n in plt.get_fignums():
            b = io.BytesIO(); plt.figure(n).savefig(b, format='png', dpi=110, bbox_inches='tight'); _jsbox.img(base64.b64encode(b.getvalue()).decode())
        plt.close('all')
    plt.show = show; plt.close('all')
_HOME = '/home/pyodide/project'
def _go(main, names, seed):
    os.makedirs(_HOME, exist_ok=True); os.chdir(_HOME)
    if _HOME not in sys.path: sys.path.insert(0, _HOME)
    linecache.clearcache(); importlib.invalidate_caches()
    for n in names:
        if n.endswith('.py'): sys.modules.pop(n[:-3], None)
    sys.stdout, sys.stderr, sys.stdin, builtins.input, time.sleep = _Out('out'), _Out('err'), _In(), _input, _nap
    sys.argv = [main]; random.seed(seed); sys.setrecursionlimit(1000)
    if 'numpy' in sys.modules: sys.modules['numpy'].random.seed(seed % 4294967295)
    os.system = _system; _mods(names); import getpass; getpass.getpass = lambda prompt='Password: ', stream=None: _input(prompt)
    m = types.ModuleType('__main__'); m.__file__ = main; m.__builtins__ = builtins; old = sys.modules['__main__']; sys.modules['__main__'] = m
    at = None; code = 0
    try:
        with open(main, encoding='utf-8') as f: src = f.read()
        exec(compile(src, main, 'exec'), m.__dict__)
    except _Halt: return None
    except SystemExit as e:
        code = 0 if e.code is None else e.code if isinstance(e.code, int) else 1
        if e.code is not None and not isinstance(e.code, int): _jsbox.write(str(e.code) + '\\n', 'err')
    except BaseException as e:
        code = 1; tb = e.__traceback__
        while tb is not None and tb.tb_frame.f_code.co_filename == '<jscalc>': tb = tb.tb_next
        short = lambda f: f.replace(_HOME + '/', '')
        t = tb
        while t is not None:
            f = short(t.tb_frame.f_code.co_filename)
            if f in names: at = [f, t.tb_lineno]
            t = t.tb_next
        if isinstance(e, SyntaxError) and e.filename and short(e.filename) in names: at = [short(e.filename), e.lineno or 1]
        s = ''.join(traceback.format_exception(type(e), e, tb)).replace(_HOME + '/', '')
        if isinstance(e, ModuleNotFoundError) and e.name in ('tkinter', 'turtle', 'pygame', '_tkinter', 'PyQt5', 'PyQt6', 'PySide6', 'customtkinter'): s += e.name + ' opens a window of its own, and there is no window here: this is a terminal. A web page with a canvas (the Web tab) can draw one.\\n'
        elif isinstance(e, ModuleNotFoundError): s += 'This library is not in the box. The ones that are: numpy, scipy, sympy, pandas, matplotlib and the standard library.\\n' if e.name and e.name + '.py' not in names else ''
        _jsbox.write(s, 'err')
    finally: sys.modules['__main__'] = old
    return [code, at]
def _check(name, src):
    try: compile(src, name, 'exec'); return None
    except SyntaxError as e: return [e.lineno or 1, e.offset or 1, e.end_lineno or 0, e.end_offset or 0, e.msg]
    except ValueError as e: return [1, 1, 0, 0, str(e)]
`;
function pyWorker(self, io, URL0, SETUP){
  let py = null, go, chk, can, plots, had = new Set(), busy = false; const state = s => io.post({t: 'state', s});
  const HALT = {}, un = (v, f) => v && v.then ? v.then(f) : v === HALT ? undefined : f(v), same = x => x;
  const box = {write: (s, c) => io.write(s, c), flush: () => io.flush(), img: b => io.img(b), can_wait: false, line: () => un(io.line(), x => x === null ? '\u0004' : x), code: () => un(io.code(), same), key: () => un(io.key(), x => x === null ? '' : x), kbhit: () => un(io.kbhit(), same), sleep: ms => io.sleep(ms), down: v => io.down(v), back: c => io.back(c)};
  const ready = (async () => { state('Getting Python ready…'); importScripts(URL0 + 'pyodide.js'); py = await loadPyodide({indexURL: URL0}); py.registerJsModule('_jsbox', box); py.runPython(SETUP, {filename: '<jscalc>'}); go = py.globals.get('_go'); chk = py.globals.get('_check'); can = py.globals.get('_can'); plots = py.globals.get('_plots'); io.post({t: 'ready'}); })();
  ready.catch(() => io.post({t: 'broken'}));
  self.onmessage = async e => {
    const d = e.data; if (d.t === 'answer' || d.t === 'key'){ if (busy) io.heard(d); return; }
    if (d.t === 'check'){ if (!chk || busy) return io.post({t: 'checked', id: d.id, r: null}); const r = chk(d.name, d.text), v = r && r.toJs ? r.toJs() : r; if (r && r.destroy) r.destroy(); return io.post({t: 'checked', id: d.id, r: v || [], ok: true}); }
    busy = true; io.start(d.skip);
    try { await ready; const names = Object.keys(d.files), H = '/home/pyodide/project'; py.FS.mkdirTree(H);
      for (const n of had) if (!names.includes(n)) try { py.FS.unlink(H + '/' + n); } catch (x){} had = new Set(names); for (const n of names) py.FS.writeFile(H + '/' + n, d.files[n]);
      const src = names.filter(n => /\.py$/.test(n)).map(n => d.files[n]).join('\n'); try { await py.loadPackagesFromImports(src, {messageCallback: m => { const q = /^Loading (.+)/.exec(m); if (q) state(`Loading ${q[1].slice(0, 80)}…`); }, errorCallback(){}}); } catch (x){ if (/fetch|network|load/i.test(String(x))) { io.write('The library could not be loaded. Check the internet connection.\n', 'err'); } }
      if (/\bmatplotlib\b/.test(src)) try { plots(); } catch (x){} state('Running…'); const t = performance.now(), L = py.toPy(names); const F = go.callPromising ? go : null; let r; box.can_wait = !!(F && d.wait); io.begin(d.inputs, box.can_wait, () => HALT);
      if (box.can_wait){ r = await F.callPromising(d.main, L, d.seed); } else r = go(d.main, L, d.seed); L.destroy(); busy = false;
      if (r === undefined || r === null){ if (io.dead) io.post({t: 'halted'}); return; } const [code, at] = r.toJs(); r.destroy(); io.flush(); io.post({t: 'end', ok: code === 0, code, ms: performance.now() - t, at: at ? {file: at[0], line: at[1]} : null});
    } catch (x){ busy = false; if (io.dead) return; io.write(`${/memory|Maximum call/i.test(String(x)) ? 'The program ran out of memory or called itself too many times.' : 'Python stopped: ' + (x && x.message || x)}\n`, 'err'); io.flush(); io.post({t: 'end', ok: false, code: 1, ms: 0, at: null, broken: true}); }
  };
}

/* ---------- the frame: starts and ends workers, passes on only known, short messages ---------- */
function frame(SRC){
  const W = {}, stuck = {}; let wasm = null, info = null, drawn = 0; const post = m => parent.postMessage(m, '*'), up = post, text = (s, n) => String(s).slice(0, n);
  const make = k => new Worker(URL.createObjectURL(new Blob([SRC[k]], {type: 'text/javascript'})));
  const end = k => { if (W[k]){ W[k].terminate(); W[k] = null; } };
  const get = k => { if (W[k]) return W[k]; const w = W[k] = make(k), up = m => post({...m, w: k}); let n = 0; w.onmessage = e => { const m = e.data; if (W[k] !== w || !m || typeof m !== 'object') return; if (++n > 4000){ end(k); up({t: 'flood', k}); return; }
      if (m.t === 'out') up({t: 'out', s: text(m.s, 210000), k: m.k === 'err' || m.k === 'in' || m.k === 'hint' ? m.k : 'out', n: +m.n || 0}); else if (m.t === 'img' && /^[A-Za-z0-9+/=]{20,6000000}$/.test(m.b)) up({t: 'img', b: m.b, n: +m.n || 0}); else if (m.t === 'halted') stuck[k] = false; else if (m.t === 'ask'){ stuck[k] = true; up({t: 'ask', p: text(m.p, 300), n: +m.n || 0, key: m.key === true}); } else if (m.t === 'alive'){ n = 0; up({t: 'alive'}); } else if (m.t === 'keys') up({t: 'keys'}); else if (m.t === 'beep') up({t: 'beep', f: +m.f || 0, ms: +m.ms || 0}); else if (m.t === 'file') up({t: 'file', name: text(m.name, 60), s: text(m.s, 200000)}); else if (m.t === 'warm') up({t: 'warm'}); else if (m.t === 'trace'){ const d = text(m.d, 8e6); n = 0; if ((drawn += d.length) > 1.5e8){ end(k); up({t: 'flood', k}); } else up({t: 'trace', d}); } else if (m.t === 'pch' && k === 'cc') parent.postMessage({t: 'pch', b: m.b}, '*', [m.b]); else if (m.t === 'built'){ wasm = m.ok ? m.wasm : null; info = m.ok ? m.trace : null; n = 0; if (m.sick) end(k); up({t: 'built', id: +m.id, ok: m.ok === true, sick: m.sick === true, link: m.link === true, text: text(m.text || '', 60000)}); } else if (m.t === 'state') up({t: 'state', s: text(m.s, 120)}); else if (m.t === 'ready') up({t: 'ready'});
      else if (m.t === 'end'){ up({t: 'end', bad: m.bad === true, ok: m.ok === true, code: +m.code || 0, ms: +m.ms || 0, at: m.at ? {file: text(m.at.file, 60), line: +m.at.line || 1} : null}); if (m.broken) end(k); n = 0; } else if (m.t === 'flood'){ end(k); up({t: 'flood', k}); } else if (m.t === 'broken'){ end(k); up({t: 'broken'}); } else if (m.t === 'checked') up({t: 'checked', id: +m.id, r: Array.isArray(m.r) ? m.r.slice(0, 5).map(x => typeof x === 'number' ? x : text(x, 300)) : null}); };
    w.onerror = e => { e.preventDefault(); if (W[k] !== w) return; end(k); if (k === 'cc') return up({t: 'built', id: 0, ok: false, sick: true, text: text(e.message || 'The compiler could not start', 500)}); up({t: 'out', s: text(e.message || 'The program could not start', 500) + '\n', k: 'err', n: 0}); up({t: 'end', ok: false, code: 1, ms: 0, at: null}); }; return w; };
  onmessage = e => { if (e.source !== parent) return; const m = e.data;
    if (m.t === 'run'){ if (m.k !== 'py' || stuck[m.k]) end(m.k); stuck[m.k] = false; if (m.k === 'wasm'){ m.wasm = wasm; m.trace = info; drawn = 0; } get(m.k).postMessage(m); } else if (m.t === 'answer' || m.t === 'key'){ if (W[m.k]) W[m.k].postMessage(m); if (m.t === 'answer') stuck[m.k] = false; } else if (m.t === 'init'){ end('cc'); get('cc').postMessage(m, Object.values(m.assets)); } else if (m.t === 'build'){ if (W.cc) W.cc.postMessage(m); else up({t: 'built', id: m.id, ok: false, sick: true, text: 'The compiler is not there.'}); } else if (m.t === 'stop') end(m.k); else if (m.t === 'warm') get('py');
    else if (m.t === 'check' && m.k === 'py'){ if (W.py) W.py.postMessage(m); else up({t: 'checked', id: m.id, r: null}); }
    else if (m.t === 'check'){ // the browser reads the program and stops at the first line, before any of it runs
      const w = new Worker(URL.createObjectURL(new Blob([`throw 0;async function _(require,module,exports){${m.text}\n}`], {type: 'text/javascript'}))), t = setTimeout(() => bye(null), 2000), bye = r => { clearTimeout(t); w.terminate(); up({t: 'checked', id: m.id, r}); }; w.onerror = x => { x.preventDefault(); const s = String(x.message || ''); bye(/SyntaxError/.test(s) ? [x.lineno || 1, Math.max(1, (x.colno || 1) - (x.lineno === 1 ? 49 : 0)), 0, 0, text(s.replace(/^.*?SyntaxError:\s*/, ''), 300)] : []); }; } };
  up({t: 'up'});
}
const RULES = `default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: ${PY}; connect-src ${PY}; worker-src blob:`;
const src = () => { const c = `(${common})(self, ${X.LIMIT.output})`, S = {js: `(${jsWorker})(self, ${c});`, py: `(${pyWorker})(self, ${c}, ${JSON.stringify(PY)}, ${JSON.stringify(PYSET)});`, cc: `(${EC.codecc.compiler})(self, ${EC.codecc.mend}, ${EC.codetrace.weave}, ${EC.codetrace.segs});`, wasm: `(${EC.codecc.machine})(self, ${c}, ${EC.codetrace.watch});`};
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${RULES}"><script>(${frame})(${JSON.stringify(S).replace(/</g, '\\u003c')});</script>`; };

EC.codebox = on => {
  let F = null, up = null, job = null, clock = 0, spent = 0, since = 0, ids = 0; const wait = new Map(), send = m => F.contentWindow.postMessage(m, '*');
  const open = () => up || (up = new Promise(ok => { F = document.createElement('iframe'); F.setAttribute('sandbox', 'allow-scripts'); F.setAttribute('aria-hidden', 'true'); F.setAttribute('referrerpolicy', 'no-referrer'); F.title = 'Program'; F.tabIndex = -1; F.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden'; F._ok = ok; F.srcdoc = src(); document.body.appendChild(F); }));
  const tick = go => { clearInterval(clock); if (go){ since = Date.now(); clock = setInterval(() => { if (spent + Date.now() - since > X.LIMIT.seconds * 1000) finish({ok: false, code: null, ms: 0, at: null, why: 'time'}, true); }, 1000); } else if (since){ spent += Date.now() - since; since = 0; } };
  const finish = (r, kill) => { if (!job) return; const k = job.k; tick(false); job = null; if (kill) send({t: 'stop', k}); on.end(r); };
  const waits = () => EC.codebox.waits && !EC.codebox.replay;
  /* the compiler: fetched once, then it stays in its worker */
  let cc = null, warm = null, ready = false; const compiler = () => cc || (cc = (async () => { const A = await EC.codecc.load(s => { if (job && job.k === 'wasm') on.state(s); }); await open(); if (job && job.k === 'wasm') on.state('Starting the compiler…'); await new Promise((ok, no) => { warm = {ok, no}; F.contentWindow.postMessage({t: 'init', assets: A.assets, lib: A.lib}, '*', Object.values(A.assets)); }); })().catch(e => { cc = null; throw e; }));
  const start = () => { const j = job; if (j.k !== 'py') tick(true); send({t: 'run', k: j.k, files: j.files, main: j.main, inputs: j.inputs, skip: j.seen, seed: j.seed, wait: waits(), t0: j.t0, oem: j.oem, limit: EC.codetrace.LIMIT.steps}); };
  window.addEventListener('message', e => {
    if (!F || e.source !== F.contentWindow || !e.data || typeof e.data !== 'object') return; const m = e.data;
    if (m.t === 'up'){ F._ok(); return; } if (m.t === 'pch'){ EC.codecc.keep(m.b); return; } if (m.t === 'warm'){ ready = true; if (warm) warm.ok(); return; } if (m.t === 'built'){ if (m.sick){ cc = null; if (warm) warm.no(new Error(String(m.text))); } if (!job || !job.id || job.id !== m.id && m.id !== 0) return; const j = job; on.built(m.ok, String(m.text), m.link, m.sick, j.screen); if (job !== j) return; if (!m.ok) finish({ok: false, code: null, ms: 0, at: null, why: 'build'}); else { j.id = 0; start(); } return; } if (m.t === 'checked'){ const f = wait.get(m.id); if (f){ wait.delete(m.id); f(m.r); } return; } if (m.t === 'state'){ if (job && (!m.w || m.w === job.k || m.w === 'cc')){ on.state(String(m.s)); if (/^(Getting|Loading)/.test(m.s)) tick(false); else if (!since) tick(true); } return; } if (!job || m.w && m.w !== job.k && !(m.w === 'cc' && job.k === 'wasm')) return;
    if (m.t === 'out'){ if (m.n) job.seen = m.n; on.out(String(m.s), m.k); } else if (m.t === 'img'){ job.seen = m.n; if (/^[A-Za-z0-9+/=]+$/.test(m.b)) on.img('data:image/png;base64,' + m.b); } else if (m.t === 'ask'){ tick(false); job.asked = m.key ? 'key' : 'line'; on.ask(String(m.p), m.key === true); } else if (m.t === 'alive'){ spent = 0; if (since) since = Date.now(); } else if (m.t === 'trace'){ let d; try { d = JSON.parse(m.d); } catch (x){ return; } if (job.trace && on.trace) on.trace(d); } else if (m.t === 'keys') on.keys(); else if (m.t === 'beep') on.beep(m.f, m.ms); else if (m.t === 'file') on.file(String(m.name), String(m.s)); else if (m.t === 'end') finish({ok: m.ok, code: m.code, ms: m.ms, at: m.at, bad: m.bad});
    else if (m.t === 'flood') finish({ok: false, code: null, ms: 0, at: null, why: 'flood'}); else if (m.t === 'broken') finish({ok: false, code: null, ms: 0, at: null, why: 'load'});
  });
  return {
    async run(p){ if (job) return false; const k = p.lang === 'js' ? 'js' : p.lang === 'python' ? 'py' : 'wasm', j = job = {k, files: p.files, main: p.main, trace: !!p.trace, inputs: (p.inputs || []).slice(), seen: 0, t0: Date.now(), seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1}; spent = 0; await open(); if (job !== j) return true;
      if (k === 'wasm'){ try { await compiler(); } catch (e){ if (job === j) finish({ok: false, code: null, ms: 0, at: null, why: 'cc', text: String(e && e.message || '')}); return true; } if (job !== j) return true; j.id = ++ids; j.files = Object.fromEntries(Object.entries(p.files).filter(([n]) => !/\.(?:c|cpp|h|hpp)$/.test(n))); const J = EC.codecc.prepare(p.files, p.lang, p.trace); j.oem = J.oem; j.screen = {cols: J.cols, hard: J.hard}; send({t: 'build', id: j.id, job: J}); return true; } start(); return true; },
    /* a program that waits is told the answer; one that cannot wait is run again up to this point, without printing twice */
    answer(s){ if (!job || job.asked !== 'line') return; s = s === null ? '\u0004' : String(s).replace(/[\r\n\0\u0004]+/g, ' ').slice(0, X.LIMIT.input); job.asked = false; job.inputs.push(job.k === 'js' && s === '\u0004' ? '' : s); if (job.k !== 'js' && waits()){ tick(true); send({t: 'answer', k: job.k, s}); } else start(); },
    key(k, vk, up){ if (!job || job.k === 'js' || job.id) return; if (!waits()){ if (up || job.asked !== 'key' || !k) return; job.asked = false; job.inputs.push('\0' + k); start(); return; } send({t: 'key', k: job.k, key: k, vk, up}); },
    stop(){ if (!job) return; if (job.id){ send({t: 'stop', k: 'cc'}); cc = null; } finish({ok: false, code: null, ms: 0, at: null, why: 'stop'}, true); }, get kind(){ return job ? job.k : ''; }, get ready(){ return ready; },
    /* null = could not look; [] = fine; otherwise [line, column, last line, last column, message] */
    async check(lang, name, text){ if (job && lang !== 'js') return null; await open(); const id = ++ids; return new Promise(ok => { wait.set(id, ok); setTimeout(() => { if (wait.delete(id)) ok(null); }, 3000); send({t: 'check', k: lang === 'js' ? 'js' : 'py', id, name, text}); }); },
    async warm(){ await open(); send({t: 'warm'}); }, compiler, get busy(){ return !!job; }, get frame(){ return F; }
  };
};
/* browsers that can pause WebAssembly let Python wait for an answer; in the others the program is run again */
EC.codebox.waits = typeof WebAssembly !== 'undefined' && 'Suspending' in WebAssembly; EC.codebox.replay = false; EC.codebox.PY = PY;
})();
