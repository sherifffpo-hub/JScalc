#!/usr/bin/env python3
"""End-to-end UI checks for JScalc in a real Chromium browser (Playwright).

Run against the local folder (a static server is started for you):
    python3 tests/ui_test.py

Run against the live site instead:
    BASE_URL=https://sherifffpo-hub.github.io/JScalc/engcalc/ python3 tests/ui_test.py

Needs:  pip install playwright   (and a Chromium that Playwright can launch)
Exit code is 0 when every check passes, 1 otherwise.
"""
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import tempfile
import threading
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAPS = ['hub', 'study']
STUDY = ['home', 'tasks', 'courses', 'calendar', 'focus', 'stats', 'room', 'projects', 'me']
ENG = ['calc', 'graph', 'solve', 'circuit', 'elec', 'notes', 'practice', 'calculus', 'linalg', 'mech', 'materials', 'ecalc', 'mecha', 'tools', 'dev', 'lab', 'sim', 'robo', 'plc', 'db', 'code']
APPS = MAPS + STUDY + ENG
TITLES = {'home': 'Home', 'tasks': 'Tasks', 'courses': 'Courses', 'focus': 'Focus', 'stats': 'Stats',
          'room': 'Study room', 'projects': 'Projects', 'hub': 'Calculator & tools', 'study': 'Study life', 'calendar': 'Calendar', 'me': 'Me',
          'calc': 'Calculator', 'graph': 'Function Graphs', 'solve': 'Equation Solver',
          'circuit': 'Logic Circuit Simulator', 'elec': 'Electric Circuit Solver',
          'notes': 'Notes', 'mech': 'Machine Design', 'practice': 'Practice', 'linalg': 'Linear Algebra', 'calculus': 'Calculus', 'materials': 'Engineering Materials', 'ecalc': 'Electrical Calculators', 'mecha': 'Mechatronics', 'tools': 'Engineering Tools',
          'dev': 'Developer Tools', 'lab': 'Lab (MATLAB-style)', 'sim': 'Arduino Simulator',
          'robo': 'Mobile Robots', 'plc': 'PLC & Process Control', 'db': 'Database', 'code': 'Coding'}

passed, failed = 0, []
PHONE = {}


SEQ_JS = r'''(() => {
 const L = EC.circuit, S = EC.lseq, out = [];
 const test = nm => {
  let r = nm; const n = L.net(), m = S.machine(Object.assign({}, n, {gates: n.gates.map(g => Object.assign({}, g, {st: 0}))})), st = L.stepper(), I = {}; n.inIds.forEach(i => I[i] = 0); let bad = 0, seed = 7;
  const outs = L.get().parts.filter(p => p.t === 'OUT').sort((a, b) => a.lab.localeCompare(b.lab, 'en', {numeric: true}));
  const pairs = [];
  for (let k = 0; k < 300; k++){ if (k){ seed = (seed * 1103515245 + 12345) & 0x7fffffff; const c = n.clk.length && k % 2 ? n.clk[0] : n.inIds[(seed >> 8) % n.inIds.length]; I[c] ^= 1; }
    if (nm === 'SRL' && I[n.inIds[0]] && I[n.inIds[1]]){ /* not allowed */ I[n.inIds[0]] = 0; }
    const a = m(I), b = st(I); n.outs.forEach((o, j) => { if ((a[o.src] | 0) !== b[outs[j].id]) bad++; }); }
  r += ' net:' + bad; L.stepper;
  // live: flip things in the drawing, plain-gate view must show the same outputs
  let lb = 0; for (let k = 0; k < 60; k++){ seed = (seed * 1103515245 + 12345) & 0x7fffffff; const c = n.clk.length && k % 2 ? n.clk[0] : n.inIds[(seed >> 8) % n.inIds.length]; if (nm === 'SRL' && L.get().parts.filter(p => p.t === 'IN' && p.id !== c && p.v).length) continue; L.toggle(c); const V = L.run().V, F = L.sim(); outs.forEach(o => { if (V[o.id] !== F[o.id]) lb++; }); }
  r += ' live:' + lb;
  try { const P = EC.bb2d.plan(); r += ' chips:' + P.chips.join('/') + ' ' + P.check.ok + (P.check.ok ? '' : JSON.stringify(P.check).slice(0, 200)); } catch (e){ r += ' bb:' + e.message; }
  try { r += ' ino:' + (EC.logic3d.sketch().code.length ? 'ok' : ''); } catch (e){ r += ' ino:' + e.message; }
  try { r += ' 3dbb:' + (EC.logic3d.breadboard().parts.length ? 'ok' : ''); } catch (e){ r += ' 3dbb:' + e.message; }
  out.push(r);
 };
 for (const k of ['dff', 'jk', 'cnt', 'ripple', 'shift']){ L.load(k); test(k); }
 for (const t of Object.keys(L.DEF).filter(t => L.DEF[t].seq)){
  const D = L.DEF[t]; let id = 1; const P = [], W = []; const add = (t, x, y, lab) => { P.push({id, t, x, y, lab, v: 0}); return id++; };
  const q = add(t, 300, 40, ''); D.ins.forEach((nm, i) => W.push({id: 900 + W.length, a: add(nm === 'CLK' ? 'CLK' : 'IN', 40, 40 + 60 * i, nm), o: 0, b: q, p: i})); D.outs.forEach((nm, i) => W.push({id: 900 + W.length, a: q, o: i, b: add('OUT', 500, 40 + 60 * i, 'O' + i), p: 0}));
  L.set({parts: P, wires: W}); test(t);
 }
 return out;
})()
'''

def check(name, ok, detail=''):
    global passed
    if ok:
        passed += 1
    else:
        failed.append(f'{name}: {detail}' if detail else name)
        print(f'  FAIL  {name}  {detail}')


def serve():
    """Serve the project folder on a free localhost port; return its base URL."""
    handler = functools.partial(QuietHandler, directory=ROOT)
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{httpd.server_address[1]}/', httpd


CXX = os.environ.get('EC_CXX') or os.path.join(tempfile.gettempdir(), 'ec-cxx')


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        n = path.split('?')[0]
        return os.path.join(CXX, os.path.basename(n)) if n.startswith('/__cxx/') else super().translate_path(path)

    def log_message(self, *a):
        pass


def open_page(browser, base, **ctx):
    """Fresh context, cleared storage, error collectors attached."""
    fresh = ctx.get('_fresh', False)
    c = browser.new_context(**{k: v for k, v in ctx.items() if k != '_fresh'})
    pg = c.new_page()
    errs, bad = [], []
    host = urlparse(base).netloc
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.on('response', lambda r: urlparse(r.url).netloc == host and r.status >= 400 and bad.append(f'{r.status} {r.url}'))
    pg.goto(base)
    pg.wait_for_load_state('networkidle')
    pg.evaluate('''localStorage.clear(); if (%s) { localStorage.setItem('ec.accounts', JSON.stringify([{uid: 't1', name: 'Tester', avatar: {}}]));
      localStorage.setItem('ec.uid', JSON.stringify('t1')); }''' % ('false' if fresh else 'true'))
    pg.reload()
    pg.wait_for_load_state('networkidle')
    return c, pg, errs, bad


def go(pg, app):
    """Open a screen the way a person does: a group on the side bar, then its branch on the mind map."""
    pg.evaluate("document.querySelectorAll('.sovl:not(#onb) [data-close]').forEach(b => b.click())")  # close a level-up
    if app in MAPS:
        pg.click(f'#dock [data-app="{app}"]')
    else:
        m = 'hub' if app in ENG else 'study'
        pg.click(f'#dock [data-app="{m}"]')
        pg.click(f'#v-{m} .mm-n[data-app="{app}"]')
    pg.wait_for_timeout(350)


def tap(loc):
    """Tap like a finger; a control covered by something else counts as a failure, not a crash."""
    try:
        loc.tap(timeout=4000)
        return True
    except Exception as e:  # noqa: BLE001 - report and carry on
        check('tap ' + str(loc), False, str(e).splitlines()[0])
        return False


def contrast(pg, sel):
    """WCAG contrast of an element's text against its own (opaque) background."""
    return pg.evaluate("""s => {
      const e = document.querySelector(s); if (!e) return 0;
      const cs = getComputedStyle(e);
      const rgb = t => { const m = t.match(/[\\d.]+/g).map(Number); return t.startsWith('color(') ? m.slice(0, 3).map(v => v * 255) : m.slice(0, 3); };
      const L = c => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); };
                       return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const a = L(rgb(cs.color)), b = L(rgb(cs.backgroundColor));
      return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }""", sel)


def lab_ready(pg):
    pg.wait_for_function("document.querySelector('#lstat').textContent.startsWith('Ready')", timeout=20000)


def desktop(browser, base):
    print('Laptop 1366x768')
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1366, 'height': 768})

    # every screen opens from the dock, with its title and URL hash
    for a in APPS:
        go(pg, a)
        check(f'{a}: view shown', pg.locator(f'#v-{a}.act').count() == 1)
        check(f'{a}: title', pg.text_content('#title') == TITLES[a], pg.text_content('#title'))
        check(f'{a}: hash', pg.evaluate('location.hash') == '#' + a, pg.evaluate('location.hash'))
        check(f'{a}: dock marks current', pg.get_attribute(f'#dock [data-app="{a}"]', 'aria-current') == 'page')
        cat = a if a in MAPS else 'hub' if a in ENG else 'study'
        check(f'{a}: its group is open', pg.locator(f'#dock .cat.on[data-app="{cat}"]').count() == 1)
        if a in MAPS:
            n = pg.locator(f'#v-{a} .mm-n').count()
            check(f'{a}: mind map branches', n == (len(ENG) if a == 'hub' else 9), str(n))
            ov = pg.evaluate(f"""(() => {{ const ns = [...document.querySelectorAll('#v-{a} .mm-n, #v-{a} .mm-c')].map(e => e.getBoundingClientRect());
              let o = 0; for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {{ const p = ns[i], q = ns[j];
              if (p.left < q.right - 2 && q.left < p.right - 2 && p.top < q.bottom - 2 && q.top < p.bottom - 2) o++; }} return o; }})()""")
            check(f'{a}: mind map nodes do not overlap', ov == 0, str(ov))

    # calculator: units, live preview, history
    go(pg, 'calc')
    pg.fill('#cinp', '5 kohm * 2 mA to V')
    pg.press('#cinp', 'Enter')
    pg.wait_for_timeout(250)
    check('calc: unit result', '= 10 V' in pg.inner_text('#hist'), pg.inner_text('#hist')[-80:])
    pg.fill('#cinp', '2+3*4')
    pg.wait_for_timeout(250)
    check('calc: live preview', '14' in pg.inner_text('#cprev'), pg.inner_text('#cprev'))
    pg.fill('#cinp', '')
    pg.locator('#hist .q').first.click()
    check('calc: history item reuses input', '5 kohm' in pg.input_value('#cinp'), pg.input_value('#cinp'))
    # a division is shown as a stacked fraction: top, a line, bottom; the decimal stays next to it
    pg.fill('#cinp', '3/4+1/6')
    pg.press('#cinp', 'Enter')
    pg.wait_for_timeout(300)
    last = pg.locator('#hist .it').last if pg.locator('#hist .it').count() else pg.locator('#hist > *').last
    fr = pg.evaluate("(() => { const f = [...document.querySelectorAll('#hist .a .frc')].pop(); if (!f) return null; const n = f.querySelector('.fn').getBoundingClientRect(), d = f.querySelector('.fd').getBoundingClientRect(); return {n: f.querySelector('.fn').textContent, d: f.querySelector('.fd').textContent, below: d.top >= n.bottom - 1, line: getComputedStyle(f.querySelector('.fn')).borderBottomStyle}; })()")
    check('calc: answer 11/12 is a stacked fraction', fr and fr['n'] == '11' and fr['d'] == '12' and fr['below'] and fr['line'] == 'solid', str(fr))
    check('calc: decimal kept next to the fraction', '0.91666' in pg.inner_text('#hist'), pg.inner_text('#hist')[-80:])
    pg.fill('#cinp', '19.6 m / s * 2')
    pg.wait_for_timeout(250)
    check('calc: units like m/s stay on one line', pg.locator('#cprev .frc').count() == 0, pg.inner_html('#cprev')[:200])
    pg.fill('#cinp', 'sqrt(3)/2')
    pg.wait_for_timeout(250)
    check('calc: preview shows √3 over 2', pg.evaluate("(() => { const f = document.querySelector('#cprev .frc'); return f ? f.querySelector('.fn').textContent + '|' + f.querySelector('.fd').textContent : ''; })()") == '√3|2', pg.inner_html('#cprev')[:200])
    pg.fill('#cinp', '')

    # solver: default cubic has roots 1, 2, 3
    go(pg, 'solve')
    pg.click('#sgo')
    pg.wait_for_timeout(400)
    out = pg.inner_text('#sout')
    check('solve: cubic roots', all(re.search(rf'x\S*\s*=\s*{r}\b', out) for r in (1, 2, 3)), out[:120])

    # graph: add a function, then undo removing it
    go(pg, 'graph')
    n0 = pg.locator('#flist .inp').count()
    pg.click('#gadd')
    pg.wait_for_timeout(200)
    check('graph: add function row', pg.locator('#flist .inp').count() == n0 + 1)

    # tools: number bases converts 0x2A
    go(pg, 'tools')
    check('tools: 0x2A is 42', '42' in pg.inner_text('#bout'), pg.inner_text('#bout')[:80])

    # circuits: lecture example, method tabs, clear + undo
    go(pg, 'elec')
    pg.select_option('#epre', 'bjt')
    pg.wait_for_timeout(500)
    eout = pg.inner_text('#eout')
    check('elec: BJT example solved', 'NODE VOLTAGES' in eout.upper() and '700 mV' in eout, eout[:120])
    parts = pg.locator('#ep > *').count()
    check('elec: parts drawn', parts > 0)
    # review notes: AC, RLC, source transformation, equation checker, netlist, copy as text
    for k, want in (('acrlc', '∠'), ('rlc', 'UNDERDAMPED'), ('srct', 'EQUIVALENT SEEN BY THE LOAD'), ('opsat', 'saturates')):
        pg.select_option('#epre', k); pg.wait_for_timeout(250); check(f'elec: example {k}', want.lower() in pg.inner_text('#eout').lower(), pg.inner_text('#eout')[:160])
    pg.select_option('#epre', 'mesh'); pg.wait_for_timeout(250); pg.click('#echk summary'); pg.fill('#echkt', '9*i1 - 3*i2 = 42\n7*i2 + 3*i1 = 10'); r = pg.inner_text('#echkr')
    check('elec: my equations are marked', '✓ 1' in r and '✗ 2' in r and 'wrong sign' in r, r); pg.fill('#echkt', '')
    pg.fill('#emn', 'ia, ib'); pg.wait_for_timeout(200); check('elec: mesh currents take my names', 'ia' in pg.text_content('#eann') and 'ib' in pg.inner_text('#eout')); pg.fill('#emn', '')
    t = pg.evaluate("EC.share.plain([document.querySelector('#eout')])"); check('elec: copy as text', 'Step 2' in t and '</' not in t and len(t) > 300, t[:120])
    pg.click('#enet'); pg.fill('.netin textarea', 'V1 1 0 9\nR1 1 0 oops'); pg.click('.netin [data-ok]'); check('elec: netlist error names the line', 'Line 2' in pg.inner_text('.netin .err'))
    pg.fill('.netin textarea', 'V1 1 0 9\nR1 1 2 1k\nR2 2 0 2k'); pg.click('.netin [data-ok]'); pg.wait_for_timeout(250); check('elec: netlist drawn and solved', pg.locator('.netin').count() == 0 and '6 V' in pg.inner_text('#eout'))
    pg.select_option('#epre', 'bjt'); pg.wait_for_timeout(200)
    for tab in pg.locator('#etabs button').all():
        tab.click()
        pg.wait_for_timeout(150)
    check('elec: every method tab renders', pg.inner_text('#eout').strip() != '')
    pg.click('#eclr')
    pg.wait_for_timeout(200)
    check('elec: clear empties drawing', pg.locator('#ep > *').count() == 0)
    check('elec: undo enabled after clear', pg.is_enabled('#eundo'))
    pg.click('#eundo')
    pg.wait_for_timeout(300)
    check('elec: undo restores parts', pg.locator('#ep > *').count() == parts)
    pg.click('#eredo')
    pg.wait_for_timeout(300)
    check('elec: redo clears again', pg.locator('#ep > *').count() == 0)
    pg.keyboard.press('Control+z')
    pg.wait_for_timeout(300)
    check('elec: Ctrl+Z undo', pg.locator('#ep > *').count() == parts)

    # component library opens and searches
    pg.click('#elib')
    pg.wait_for_timeout(300)
    search = pg.locator('[aria-label="Search components"]')
    check('library: opens', search.count() == 1 and search.is_visible())
    if search.count():
        search.fill('zener')
        pg.wait_for_timeout(300)
        check('library: search finds zener', 'zener' in pg.inner_text('body').lower())
        pg.click('[aria-label="Close library"]')
        pg.wait_for_timeout(200)

    # logic simulator: an example builds a truth table
    go(pg, 'circuit')
    opts = pg.eval_on_selector_all('#cpre option', 'o => o.map(x => x.value).filter(Boolean)')
    if opts:
        pg.select_option('#cpre', opts[0])
        pg.wait_for_timeout(400)
    check('logic: truth table rows', pg.locator('#ttab tr').count() > 2, str(pg.locator('#ttab tr').count()))

    # logic -> code export window
    pg.click('#ccode')
    pg.wait_for_timeout(200)
    check('logic export: window opens', pg.is_visible('#codebox'))
    check('logic export: Verilog module', 'module circuit' in pg.inner_text('#cvpre'), pg.inner_text('#cvpre')[:80])
    pg.click('#cvtabs [data-l=vhdl]')
    check('logic export: VHDL entity', 'entity circuit is' in pg.inner_text('#cvpre'))
    pg.click('#cvtabs [data-l=c]')
    pg.click('#cvopt [data-v=min]')
    check('logic export: minimised C', 'Minimised' in pg.inner_text('#cvpre') and 'int main' in pg.inner_text('#cvpre'))
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(100)
    check('logic export: Escape closes, focus back on Code', pg.is_hidden('#codebox') and pg.evaluate('document.activeElement.id') == 'ccode')

    # circuits -> SPICE
    go(pg, 'elec')
    pg.select_option('#epre', 'nodal')
    pg.wait_for_timeout(300)
    pg.click('#espice')
    pg.wait_for_timeout(200)
    net = pg.inner_text('#cvpre')
    check('spice export: netlist', net.startswith('* ') and '.op' in net and net.rstrip().endswith('.end') and 'R1 ' in net, net[:120])
    pg.click('#cvx')

    # K-map, solver and graph -> code
    go(pg, 'tools')
    pg.click('[data-tab=kmap]')
    pg.click('[data-n="3"]')
    pg.click('td[data-m="1"]')
    pg.click('#kcode')
    pg.wait_for_timeout(150)
    check('kmap export: module', 'module kmap' in pg.inner_text('#cvpre'))
    pg.click('#cvx')
    go(pg, 'solve')
    pg.click('#scode')
    pg.wait_for_timeout(150)
    pg.click('#cvtabs [data-l=python]')
    check('solve export: Newton in Python', 'def solve' in pg.inner_text('#cvpre'), pg.inner_text('#cvpre')[:80])
    pg.click('#cvx')
    go(pg, 'graph')
    pg.click('#gcode')
    pg.wait_for_timeout(150)
    pg.click('#cvtabs [data-l=c]')
    check('graph export: C functions', 'double y1(' in pg.inner_text('#cvpre'), pg.inner_text('#cvpre')[:120])
    pg.click('#cvx')

    # developer tools
    go(pg, 'dev')
    pg.click('#v-dev [data-tab=prog]')
    pg.fill('#dpx', '0xFF + 1 << 4')
    pg.wait_for_timeout(100)
    check('dev: C precedence (0xFF + 1) << 4 = 4096', '4096' in pg.inner_text('#dpo'), pg.inner_text('#dpo')[:60])
    pg.click('#v-dev [data-pw="8"]')
    check('dev: 8-bit grid has 8 bits', pg.locator('#dpb .bitc').count() == 8)
    pg.click('#v-dev [data-pw="32"]')
    pg.fill('#dpx', '0')
    pg.click('.bitc[data-bit="4"]')
    check('dev: tapping a bit writes it back', pg.input_value('#dpx') == '0x10', pg.input_value('#dpx'))
    pg.click('#v-dev [data-tab=float]')
    pg.fill('#dfx', '0.1')
    pg.wait_for_timeout(100)
    check('dev: 0.1 as float is 0x3DCCCCCD', '0x3DCCCCCD' in pg.inner_text('#dfo'))
    check('dev: float strip has 32 bits', pg.locator('#dfs .fb').count() == 32)
    pg.click('#v-dev [data-tab=hash]')
    pg.fill('#dht', '123456789')
    pg.wait_for_timeout(100)
    check('dev: CRC-32 check value', '0xCBF43926' in pg.inner_text('#dho'))
    pg.click('#v-dev [data-tab=emb]')
    for k in ('adc', 'div', 'tim', 'uart', 'led', 'i2c'):
        pg.click(f'#v-dev [data-emb={k}]')
        pg.wait_for_timeout(100)
        out = pg.inner_text('#debody .card:nth-child(2) .res')
        check(f'dev embedded {k}: result', out.strip() != '' and 'rror:' not in out, out[:80])
    pg.click('#v-dev [data-emb=tim]')
    pg.select_option('#etk', 'stm16')
    pg.fill('#etc', '72M')
    pg.fill('#etf', '20k')
    pg.wait_for_timeout(100)
    check('dev timer: STM32 ARR 3599', 'TIMx->ARR  = 3599' in pg.inner_text('#etcode'))
    pg.click('#v-dev [data-tab=code]')
    pg.click('#v-dev [data-cl=c]')
    check('dev code: C output', '#include <math.h>' in pg.inner_text('#dco2'))

    # lab: MATLAB-style code runs in a worker; output, workspace and figures come back
    go(pg, 'lab')
    pg.click('#lcmd')
    pg.keyboard.type('A = magic(3); d = det(A)')
    pg.keyboard.press('Enter')
    lab_ready(pg)
    check('lab: command runs', 'd = -360' in pg.inner_text('#lout'), pg.inner_text('#lout')[-120:])
    pg.keyboard.type('x = linspace(0, 2*pi); plot(x, sin(x)); title("sine")')
    pg.keyboard.press('Enter')
    lab_ready(pg)
    pg.wait_for_timeout(300)
    check('lab: figure drawn', pg.locator('#lcv').is_visible() and pg.evaluate("document.querySelector('#lcv').width") > 100)
    check('lab: figure tab', pg.locator('#lfigbar [data-fig="1"]').count() == 1)
    pg.click('#v-lab [data-side=ws]')
    ws = pg.inner_text('#lws')
    check('lab: workspace lists variables', 'A' in ws and 'd' in ws and '3×3' in ws, ws[:120])
    pg.click('#v-lab [data-side=fig]')
    pg.keyboard.press('Escape')
    pg.click('#lcmd')
    pg.keyboard.type('nosuchfn(1)')
    pg.keyboard.press('Enter')
    lab_ready(pg)
    check('lab: errors shown in red', pg.locator('#lout .err').count() >= 1)
    pg.select_option('#lex', 'Symbolic math')
    lab_ready(pg)
    check('lab: symbolic example', '3*x^2 - 12*x + 11' in pg.inner_text('#lout'), pg.inner_text('#lout')[-200:])
    pg.select_option('#lex', 'Control: step & Bode')
    lab_ready(pg)
    check('lab: control example', 'Continuous-time transfer function.' in pg.inner_text('#lout'))
    check('lab: two figures', pg.locator('#lfigbar [data-fig]').count() >= 2)
    pg.evaluate("(() => { const e = document.querySelector('#lsrc'); e.value = 'syms y(t)\\ndsolve(diff(y,t) == 1 + y^2, y(0) == 0)'; e.dispatchEvent(new Event('input')); })()"); pg.click('#lrun')
    try: pg.wait_for_function("document.querySelector('#lout').textContent.includes('tan(t)')", timeout=20000)
    except Exception: pass
    lab_ready(pg)
    check('lab: dsolve in the page (nonlinear, loads the calculus engine)', 'tan(t)' in pg.inner_text('#lout'), pg.inner_text('#lout')[-160:])
    pg.click('#lcmd')
    pg.keyboard.type('k = 0; while true, k = k + 1; end')
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(800)
    check('lab: endless loop keeps the page alive', pg.evaluate('1 + 1') == 2 and pg.is_enabled('#lstop'))
    pg.click('#lstop')
    pg.wait_for_timeout(300)
    check('lab: stop', 'terminated' in pg.inner_text('#lout') and pg.text_content('#lstat').startswith('Ready'))
    pg.click('#lrun')
    lab_ready(pg)
    check('lab: editor file runs', 'm = ' in pg.inner_text('#lout'), pg.inner_text('#lout')[-120:])

    check('laptop: no page errors', not errs, str(errs[:3]))
    check('laptop: no missing files', not bad, str(bad[:3]))
    c.close()


def bench(browser, base):
    """Arduino bench, logic blocks and the breadboard."""
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1366, 'height': 768})
    # Arduino simulator: code compiles, runs on the 3D bench, parts show what the code writes
    go(pg, 'sim')
    pg.wait_for_function('EC.sim && EC.sim.ready', timeout=20000)
    check('sim: 3D bench drawn', pg.locator('#arstage canvas').is_visible())
    def sim_ex(k, wait=1800):
        pg.select_option('#arex', k)
        pg.wait_for_timeout(wait)
    sim_ex('lcd')
    lcd = pg.evaluate("EC.sim.rt.devices.find(d => d.type === 'lcd').text()")
    check('sim: LCD shows the text', lcd[0].startswith('Hello, world!') and lcd[1].startswith('Up: '), str(lcd))
    check('sim: running status', pg.text_content('#arstat').startswith('Running'), pg.text_content('#arstat'))
    var = pg.evaluate('''(() => { const c = document.querySelector('#arstage canvas'), t = document.createElement('canvas'); t.width = 64; t.height = 64;
      const g = t.getContext('2d'); g.drawImage(c, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data; const s = new Set();
      for (let i = 0; i < d.length; i += 4) s.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); return s.size; })()''')
    check('sim: the 3D picture is not blank', var > 40, str(var))
    sim_ex('button', 1200)
    bt = pg.evaluate("(() => { const p = EC.sim.project.parts.find(p => p.t === 'button'); return EC.sim.screenOf(p.id, 'press'); })()")
    led = lambda: pg.evaluate("EC.sim.rt.pinOut(8)")
    before = led()
    pg.mouse.move(bt['x'], bt['y']); pg.mouse.down(); pg.wait_for_timeout(150); pg.mouse.up(); pg.wait_for_timeout(300)
    check('sim: clicking the 3D button toggles the LED', before == 0 and led() == 1, f'{before} -> {led()}')
    check('sim: serial monitor shows prints', 'LED is on' in pg.inner_text('#arout'), pg.inner_text('#arout')[-80:])
    sim_ex('serial', 800)
    pg.fill('#arinp', '2 5'); pg.click('#arsend'); pg.wait_for_timeout(1600)
    check('sim: serial input reaches the sketch', '2 + 5 = 7' in pg.inner_text('#arout'), pg.inner_text('#arout')[-120:])
    n0 = pg.evaluate('EC.sim.project.parts.length')
    pg.click('#arpal [data-t=servo]'); pg.wait_for_timeout(300)
    check('sim: tap a part in the 3D parts bar adds it', pg.evaluate('EC.sim.project.parts.length') == n0 + 1 and pg.locator('#arprops').is_visible())
    th = pg.evaluate("[...document.querySelectorAll('#arpal .pthumb')].filter(e => /^url\\(/.test(e.style.backgroundImage)).length")
    check('sim: every part in the bar has a 3D picture', th == pg.evaluate("document.querySelectorAll('#arpal .pal').length") and th >= 30, str(th))
    pg.click('#arprops [data-pact=del]'); pg.wait_for_timeout(200)
    check('sim: delete a part', pg.evaluate('EC.sim.project.parts.length') == n0)
    pg.click('#arpal [data-t=led]'); pg.wait_for_timeout(200)
    src = pg.locator('#arpal [data-t=button]').bounding_box(); st = pg.locator('#arstage').bounding_box()
    n1 = pg.evaluate('EC.sim.project.parts.length')
    pg.mouse.move(src['x'] + src['width'] / 2, src['y'] + src['height'] / 2); pg.mouse.down()
    for i in range(1, 13):
        pg.mouse.move(src['x'] + (st['x'] + st['width'] * .3 - src['x']) * i / 12, src['y'] + (st['y'] + st['height'] * .7 - src['y']) * i / 12); pg.wait_for_timeout(25)
    pg.mouse.up(); pg.wait_for_timeout(300)
    check('sim: drag a part from the bar onto the bench', pg.evaluate('EC.sim.project.parts.length') == n1 + 1 and pg.evaluate('EC.sim.project.parts.at(-1).t') == 'button')
    sim_ex('servo', 1500)
    check('sim: servo turns to the knob', pg.evaluate("EC.sim.rt.devices.find(d => d.type === 'servo').angle") == 90)
    check('sim: the code is hidden until asked for', not pg.evaluate("document.querySelector('.simgrid').classList.contains('code')"))
    check('sim: an arrow with </> points out of the Arduino', pg.locator('#arcall').is_visible() and '</>' in pg.inner_text('#arcall'))
    chip = pg.evaluate("(() => { const c = document.querySelector('#arcall'), r = document.querySelector('#arstage').getBoundingClientRect(); return {x: r.left + parseFloat(c.style.left), y: r.top + parseFloat(c.style.top) + 4}; })()")
    pg.mouse.click(chip['x'], chip['y']); pg.wait_for_timeout(450)
    check('sim: clicking the Arduino board opens its code', pg.evaluate("document.querySelector('.simgrid').classList.contains('code')") and pg.locator('#arsrc').is_visible())
    pg.click('#arcclose'); pg.wait_for_timeout(350)
    check('sim: the code drawer closes', not pg.evaluate("document.querySelector('.simgrid').classList.contains('code')"))
    pg.click('#arcall'); pg.wait_for_timeout(350)
    check('sim: the </> arrow opens the code', pg.evaluate("document.querySelector('.simgrid').classList.contains('code')"))
    pg.evaluate('''EC.sim.load(`void setup(){ pinMode(11,OUTPUT);pinMode(12,OUTPUT);pinMode(8,OUTPUT);pinMode(2,OUTPUT);pinMode(3,OUTPUT);Serial.begin(115200);
 digitalWrite(8,LOW); shiftOut(11,12,MSBFIRST,0xA5); digitalWrite(8,HIGH); digitalWrite(2,HIGH); digitalWrite(3,HIGH);
 Serial.print("and=");Serial.println(digitalRead(4)); Serial.print("joy=");Serial.println(analogRead(A0)); for (int i = 0; i < 20; i++){ Serial.println(i * i); } }
void loop(){}`, [{t:'sr595',id:'s',x:100,z:0,p:{}},{t:'ic',id:'i',x:60,z:70,p:{}},{t:'joystick',id:'j',x:-60,z:80,p:{x:14,jx:.25}}])''')
    pg.wait_for_timeout(1500)
    out = pg.inner_text('#arout')
    check('sim: 74HC595 shows the shifted byte on Q0-Q7', pg.evaluate("EC.sim.project.parts.find(q => q.id === 's').state.q") == 0xA5)
    check('sim: 74HC08 chip output follows its inputs', 'and=1' in out, out[:80])
    check('sim: joystick X reads 256 at a quarter', 'joy=256' in out, out[:80])
    pg.click('[data-ser=plot]'); pg.wait_for_timeout(300)
    check('sim: serial plotter draws', pg.locator('#arplot').is_visible() and pg.evaluate("(() => { const c = document.querySelector('#arplot'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })()") > 200)
    pg.click('[data-ser=mon]')
    pg.click('#arlab'); pg.wait_for_timeout(1800)
    check('sim: → Lab sends the serial numbers to the Lab', pg.evaluate("location.hash").endswith('lab') and 'serial' in pg.inner_text('#lout'), pg.inner_text('#lout')[-160:])
    check('laptop: no page errors', not errs, str(errs[:3]))
    c.close()


def wiring(browser, base):
    """Hand-made wiring on the Arduino bench: shorts and wrong wires are named; transistor, diode, pull-ups, relay, motor and strip work."""
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1366, 'height': 768})
    go(pg, 'sim'); pg.wait_for_function('EC.sim && EC.sim.ready', timeout=20000)
    def project(code, parts, wires, wait=700):
        """parts: (type, id, {props}); wires: 'a>b' with h:13 (Arduino pin), id.leg"""
        ps = [{'t': t, 'id': i, 'x': 150 + 45 * (k % 3), 'z': -90 + 45 * (k // 3), 'r': 0, 'p': p} for k, (t, i, p) in enumerate(parts)]
        ws = [{'a': a, 'b': b, 'c': 0xffffff} for a, b in (tuple(x if x.startswith('h:') or x.startswith('bb:') else 'p:' + x.replace('.', ':') for x in w.split('>')) for w in wires)]
        pg.evaluate("a => EC.sim.loadProject(a)", {'code': code, 'parts': ps, 'wires': ws, 'bb': {'size': 'half', 'wires': 'manual', 'mcu': True}})
        pg.wait_for_function('EC.sim.rt && !EC.sim.rt.done', timeout=15000); pg.wait_for_timeout(wait)
        return pg.evaluate('EC.sim.faults')
    out = lambda p, v: 'void setup() { pinMode(%d, OUTPUT); digitalWrite(%d, %s); }\nvoid loop() { }' % (p, p, v)
    look = lambda i: max(pg.evaluate(f"EC.sim.look('{i}')") or [0])
    LED = ('led', 'l', {'color': 'red'})
    f = project(out(13, 'HIGH'), [LED], ['h:13>l.pin', 'l.k>h:GND']); check('wiring: LED on pin 13 lights, no fault', not f and look('l') > 2, f'{f} {look("l")}')
    f = project(out(13, 'HIGH'), [LED], ['h:13>l.pin']); check('wiring: LED without GND stays dark', look('l') == 0 and pg.evaluate("EC.sim.project.parts[0].state.miss") == ['K → GND'])
    f = project(out(13, 'HIGH'), [LED], ['h:13>l.pin', 'l.k>h:GND', 'h:5V>h:GND']); check('wiring: 5V to GND is a short, everything goes dark', len(f) == 1 and 'Short circuit: 5V' in f[0] and look('l') == 0 and pg.locator('#arfault.on').is_visible(), str(f))
    f = project(out(13, 'HIGH'), [LED], ['h:13>l.pin', 'l.k>h:GND', 'h:5V>bb:tp3', 'h:GND>bb:tn3', 'bb:tp5>bb:a5', 'bb:c5>bb:tn8']); check('wiring: a short through the breadboard is found', any('Short circuit' in x for x in f), str(f))
    f = project(out(8, 'HIGH'), [], ['h:8>h:GND']); check('wiring: output HIGH tied to GND', any('D8' in x and 'GND' in x for x in f), str(f))
    f = project(out(8, 'LOW'), [], ['h:8>h:GND']); check('wiring: output LOW on GND is harmless', not f, str(f))
    f = project(out(8, 'LOW'), [], ['h:8>h:5V']); check('wiring: output LOW tied to 5V', any('D8' in x and '5V' in x for x in f), str(f))
    f = project('void setup() { pinMode(8, OUTPUT); pinMode(9, OUTPUT); digitalWrite(8, HIGH); }\nvoid loop() { }', [], ['h:8>h:9']); check('wiring: two outputs fight', any('D8' in x and 'D9' in x for x in f), str(f))
    f = project(out(8, 'HIGH'), [('resistor', 'r', {'ohm': 1000})], ['h:8>r.pin', 'r.k>h:GND']); check('wiring: an output with a resistor to GND is fine', not f, str(f))
    f = project(out(13, 'HIGH'), [('resistor', 'r', {'ohm': 10000})], ['h:5V>r.pin', 'r.k>h:GND']); check('wiring: a resistor across the supply is no short', not f, str(f))
    f = project(out(13, 'HIGH'), [('diode', 'd', {})], ['h:5V>d.pin', 'd.k>h:GND']); check('wiring: a diode across the supply', any('diode' in x for x in f), str(f))
    f = project(out(13, 'HIGH'), [('capacitor', 'c', {'uf': 100})], ['h:5V>c.k', 'c.pin>h:GND']); check('wiring: capacitor the wrong way round', any('capacitor' in x for x in f), str(f))
    f = project(out(13, 'HIGH'), [('npn', 't', {})], ['h:5V>t.c', 't.k>h:GND', 'h:13>t.pin']); check('wiring: transistor with no load', any('transistor' in x for x in f), str(f))
    f = project(out(13, 'HIGH'), [LED, ('resistor', 'r', {'ohm': 220})], ['h:13>r.pin', 'r.k>l.pin', 'l.k>h:GND']); check('wiring: LED through a resistor', not f and look('l') > 2, str(f))
    f = project(out(13, 'HIGH'), [LED, ('diode', 'd', {})], ['h:13>d.pin', 'd.k>l.pin', 'l.k>h:GND']); a = look('l')
    f2 = project(out(13, 'HIGH'), [LED, ('diode', 'd', {})], ['h:13>d.k', 'd.pin>l.pin', 'l.k>h:GND']); check('wiring: a diode passes one way only', a > 2 and look('l') == 0 and not f and not f2, f'{a} {look("l")}')
    RD = 'void setup() { Serial.begin(9600); pinMode(2, INPUT); pinMode(3, INPUT); Serial.print(digitalRead(2)); Serial.print(digitalRead(3)); Serial.print("|"); }\nvoid loop() { }'
    f = project(RD, [('resistor', 'u', {'ohm': 10000}), ('resistor', 'd', {'ohm': 10000})], ['h:5V>u.pin', 'u.k>h:2', 'h:3>d.pin', 'd.k>h:GND']); check('wiring: pull-up reads 1, pull-down reads 0', '10|' in pg.inner_text('#arout') and not f, pg.inner_text('#arout')[-40:])
    BT = 'void setup() { pinMode(2, INPUT); pinMode(13, OUTPUT); }\nvoid loop() { digitalWrite(13, !digitalRead(2)); delay(5); }'
    f = project(BT, [('button', 'b', {'wire': 'gnd'}), ('resistor', 'u', {'ohm': 10000}), LED], ['h:5V>u.pin', 'u.k>h:2', 'b.pin>h:2', 'b.o>h:GND', 'h:5V>l.pin', 'l.k>h:GND'])
    bt = pg.evaluate("EC.sim.screenOf('b', 'press')"); led = lambda: pg.evaluate('EC.sim.rt.pinOut(13)'); a = led(); pg.mouse.move(bt['x'], bt['y']); pg.mouse.down(); pg.wait_for_timeout(250); b2, b3 = led(), look('l'); pg.mouse.up(); pg.wait_for_timeout(250)
    check('wiring: button with a pull-up resistor; the 5V LED stays on while it is pressed', (a, b2, led()) == (0, 1, 0) and b3 > 2, f'{a} {b2} {led()} {b3}')
    NP = lambda duty: 'void setup() { analogWrite(9, %d); }\nvoid loop() { }' % duty
    TW = ['h:9>r.pin', 'r.k>t.pin', 't.k>h:GND', 'h:5V>m.pin', 'm.k>t.c']; TP = lambda m: [('npn', 't', {}), ('resistor', 'r', {'ohm': 1000}), (m, 'm', {})]
    f = project(NP(255), TP('motor'), TW); full = pg.evaluate("EC.sim.project.parts[2].state.rpm"); f2 = project(NP(127), TP('motor'), TW); half = pg.evaluate("EC.sim.project.parts[2].state.rpm"); f3 = project(NP(0), TP('motor'), TW); off = pg.evaluate("EC.sim.project.parts[2].state.rpm")
    check('wiring: a transistor drives a motor, PWM sets its speed', full == 9000 and 4300 < half < 4700 and off == 0 and not (f or f2 or f3), f'{full} {half} {off} {f} {f2}')
    project(NP(255), TP('led'), TW); a = look('m'); project(NP(0), TP('led'), TW); check('wiring: a transistor switches an LED', a > 2 and look('m') == 0, f'{a}')
    f = project(NP(255), [('npn', 't', {}), ('led', 'm', {'color': 'green'})], ['h:9>t.pin', 'h:5V>m.pin', 'm.k>t.c']); check('wiring: with the emitter open nothing flows', look('m') == 0)
    f = project(out(7, 'HIGH'), [('relay', 'q', {})], ['h:7>q.pin', 'q.v>h:5V', 'q.g>h:GND']); a = pg.evaluate("EC.sim.project.parts[0].state.on"); project(out(7, 'LOW'), [('relay', 'q', {})], ['h:7>q.pin', 'q.v>h:5V', 'q.g>h:GND']); check('wiring: relay on and off', (a, pg.evaluate("EC.sim.project.parts[0].state.on")) == (1, 0), str(a))
    f = project(out(7, 'HIGH'), [('relay', 'q', {})], ['h:7>q.pin', 'q.v>h:5V']); check('wiring: relay without GND names the missing wire', pg.evaluate("EC.sim.project.parts[0].state.miss") == ['G → GND'], str(pg.evaluate("EC.sim.project.parts[0].state.miss")))
    # every part with the automatic wires, driven by code
    load = lambda code, parts: (pg.evaluate("([c, p]) => EC.sim.load(c, p)", [code, [{'t': t, 'id': i, 'x': 60 + 40 * k, 'z': -20, 'p': p} for k, (t, i, p) in enumerate(parts)]]), pg.wait_for_function('EC.sim.rt && !EC.sim.rt.done'), pg.wait_for_timeout(700))
    load('void setup() { for (int i = 2; i < 12; i++) { pinMode(i, OUTPUT); digitalWrite(i, i % 2); } }\nvoid loop() { }', [('ledbar', 'b', {f'l{i}': i + 1 for i in range(1, 11)})]); L = pg.evaluate("EC.sim.look('b')"); check('parts: LED bar shows ten pins', [x > 1 for x in L] == [i % 2 == 1 for i in range(2, 12)], str(L))
    load('void setup() { analogWrite(5, 128); pinMode(7, OUTPUT); digitalWrite(7, HIGH); }\nvoid loop() { }', [('motor', 'm', {'pin': 5}), ('relay', 'r', {'pin': 7})]); check('parts: motor speed follows PWM, relay is on', abs(pg.evaluate("EC.sim.project.parts[0].state.rpm") - 4518) < 5 and pg.evaluate("EC.sim.project.parts[1].state.on") == 1)
    load('#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel s(30, 6, NEO_GRB + NEO_KHZ800);\nvoid setup() { s.begin(); s.setPixelColor(29, s.Color(0, 0, 255)); s.fill(s.Color(9, 0, 0), 0, 3); s.show(); }\nvoid loop() { }', [('neo', 'n', {'pin': 6, 'n': 30, 'shape': 'strip'})]); check('parts: LED strip of 30', pg.evaluate("(() => { const d = EC.sim.rt.devices[0]; return [d.n, d.shown[29], d.shown[2], d.shown[3]].join(); })()") == '30,255,589824,0')
    load('void setup() { analogWrite(9, 255); analogWrite(10, 0); analogWrite(11, 128); }\nvoid loop() { }', [('rgb', 'c', {'r': 9, 'g': 10, 'b': 11})]); check('parts: RGB LED lit', look('c') > 0)
    load('class Led { byte p; public: Led(byte p) : p(p) { pinMode(p, OUTPUT); } void set(bool v) { digitalWrite(p, v); } };\nLed l[2] = {Led(12), Led(13)};\nvoid setup() { for (Led &x : l) x.set(true); PORTB &= ~(1 << 4); }\nvoid loop() { }', [('led', 'a', {'pin': 12}), ('led', 'b', {'pin': 13})]); check('parts: own classes and PORTB drive the LEDs', look('a') == 0 and look('b') > 2)
    check('wiring: no page errors', not errs, str(errs[:3])); check('wiring: no missing files', not bad, str(bad[:3]))
    c.close()


def logic(browser, base):
    """Logic blocks, memory, delays, chips on the breadboard."""
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1366, 'height': 768})
    # logic: the part groups (plexers, arithmetic, flip-flops, displays)
    go(pg, 'circuit')
    pg.click('.ccats [data-cat=mem]'); pg.wait_for_timeout(150)
    check('logic: Flip-flops group lists D / JK / T flip-flops and a counter', all(pg.locator(f'#v-circuit .pal[data-t={t}]').count() == 1 for t in ['DFF', 'JKFF', 'TFF', 'CNT4']))
    n0 = pg.evaluate('EC.circuit.get().parts.length')
    pg.click('#v-circuit .pal[data-t=DFF]'); bx = pg.locator('#csvg').bounding_box(); pg.mouse.click(bx['x'] + bx['width'] * .4, bx['y'] + bx['height'] * .5); pg.wait_for_timeout(200)
    check('logic: tap D FF then the sheet places a flip-flop', pg.evaluate('EC.circuit.get().parts.length') == n0 + 1 and pg.evaluate('EC.circuit.get().parts.slice(-1)[0].t') == 'DFF')
    pg.click('.ccats [data-cat=gates]')
    bad = pg.evaluate("""(() => { const L = EC.circuit, out = [];
      for (const t of Object.keys(L.DEF)){ const D = L.DEF[t]; if (D.seq || !D.f || ['IN','OUT','CLK'].includes(t)) continue;
        const p = {id: 1, t, x: 300, y: 40, lab: '', n: D.gate ? 3 : undefined}, sp = L.spec(p), P = [p], W = []; let id = 2;
        const ins = sp.ins.map((nm, i) => { const q = {id: id++, t: 'IN', x: 40, y: 40 + i * 50, lab: 'I' + String(i).padStart(2, '0'), v: 0}; P.push(q); W.push({id: 900 + W.length, a: q.id, b: 1, p: i}); return q; });
        const outs = sp.outs.map((nm, j) => { const q = {id: id++, t: 'OUT', x: 600, y: 40 + j * 50, lab: 'O' + j, v: 0}; P.push(q); W.push({id: 900 + W.length, a: 1, o: j, b: q.id, p: 0}); return q; });
        L.set({parts: P, wires: W});
        for (let m = 0; m < Math.min(1 << ins.length, 512); m++){ const over = {}, I = []; ins.forEach((q, i) => { over[q.id] = (m >> (ins.length - 1 - i)) & 1; I.push(over[q.id]); });
          const want = D.f(I, p), a = L.run(over).V, f = L.sim(over); outs.forEach((q, j) => { if (a[q.id] !== want[j] || f[q.id] !== want[j]) out.push(t + ':' + m); }); } }
      return out.slice(0, 5); })()""")
    check('logic: every MUX / decoder / encoder / adder / comparator works, also as plain gates', bad == [], bad)
    pg.evaluate("EC.circuit.load('cnt')")
    cnt = pg.evaluate("(() => { const L = EC.circuit, C = L.get(), ck = C.parts.find(p => p.t === 'CLK'); for (let i = 0; i < 10; i++) L.toggle(ck.id); const V = L.run().V; return C.parts.filter(p => p.t === 'OUT').map(p => V[p.id]).join(''); })()")
    check('logic: 4-bit counter counts 5 clock edges (Q3..Q0 = 0101)', cnt == '01010', cnt)
    check('logic: clocked circuits show a timing diagram', pg.locator('#tseq').is_visible() and pg.locator('#tseq svg path').count() >= 5)
    res = pg.evaluate(SEQ_JS)
    check('logic: flip-flops, latches, registers and counters work the same as code, in 3D and as chips', len(res) == 14 and all('net:0 live:0' in r and ' true ' in r and 'ino:ok 3dbb:ok' in r for r in res), str([r for r in res if 'net:0 live:0' not in r or ' true ' not in r or 'ino:ok 3dbb:ok' not in r])[:400])
    pg.evaluate("EC.circuit.load('cnt')"); pg.click('#ccode'); pg.wait_for_timeout(300)
    check('logic: a counter exports as Verilog', 'always @(posedge CLK or posedge CLR)' in pg.inner_text('#cvpre'), pg.inner_text('#cvpre')[:200]); pg.click('#cvx')
    pg.evaluate("EC.circuit.load('haz')"); pg.click('#tdly summary'); pg.wait_for_timeout(200); tx = pg.inner_text('#tdlb')
    check('logic delays: critical path and glitch', '7 + 7 + 6 = 20 ns' in tx and 'Glitch on Y' in tx and 'lasts 7 ns' in tx, tx[-300:])
    pg.fill('#tdlb [data-d=NOT]', '10'); pg.press('#tdlb [data-d=NOT]', 'Tab'); pg.wait_for_timeout(200)
    check('logic delays: my own delay values', '10 + 7 + 6 = 23 ns' in pg.inner_text('#tdlb')); pg.fill('#tdlb [data-d=NOT]', '7'); pg.press('#tdlb [data-d=NOT]', 'Tab'); pg.click('#tdly summary')
    pg.evaluate("EC.circuit.load('cnt')")
    for i in range(10): pg.evaluate("EC.circuit.toggle(EC.circuit.get().parts.find(p => p.t === 'CLK').id)")
    q = "(() => { const C = EC.circuit.get(), V = EC.circuit.run().V; return C.parts.filter(p => p.t === 'OUT').map(p => V[p.id]).join(''); })()"
    b4 = pg.evaluate(q); pg.click('#cclk'); pg.wait_for_timeout(1600); pg.click('#cclk')
    check('logic: ▶ Clock runs the clock by itself', pg.evaluate(q) != b4 and pg.locator('#tseq svg').count() == 1, b4 + ' -> ' + pg.evaluate(q))
    pg.evaluate("EC.circuit.load('add4')")
    check('logic: 4-bit adder turns into plain gates for the chips view', pg.evaluate("EC.bb2d.plan().check.ok"), pg.evaluate("JSON.stringify(EC.bb2d.plan().check).slice(0, 200)"))
    go(pg, 'circuit'); pg.evaluate("EC.circuit.load('fa')")
    pg.click('#c3d'); pg.wait_for_function('EC.logic3d.ready', timeout=15000); pg.wait_for_timeout(600)
    ins = pg.evaluate("EC.circuit.get().parts.filter(q => q.t === 'IN').map(q => q.id)")
    for i in ins: pg.evaluate(f"(() => {{ const p = EC.circuit.get().parts.find(q => q.id === {i}); if (p.v) EC.circuit.toggle({i}); }})()")
    for i in ins[:2]:
        sp = pg.evaluate(f'EC.logic3d.screenOf({i})'); pg.mouse.click(sp['x'], sp['y']); pg.wait_for_timeout(200)
    V = pg.evaluate("(() => { const C = EC.circuit.get(), V = EC.circuit.sim(); return C.parts.filter(q => q.t === 'OUT').map(q => q.lab + '=' + V[q.id]).join(' '); })()")
    check('logic 3D: clicking the 3D switches runs the full adder (1+1 = 10)', V == 'S=0 Cout=1', V)
    code = pg.evaluate('EC.logic3d.sketch().code')
    check('logic → Arduino: sketch has the gates', 'bool g' in code and 'digitalWrite(PIN_Cout' in code)
    pg.click('#l3ino'); pg.wait_for_function("EC.sim.rt && !EC.sim.rt.done && EC.sim.project.parts.length === 5", timeout=15000); pg.wait_for_timeout(1200)
    check('logic → Arduino: runs with switches and LEDs', pg.evaluate("EC.sim.rt.pinOut(6)") == 1 and pg.evaluate("EC.sim.rt.pinOut(5)") == 0, pg.inner_text('#arout')[:120])
    check('logic → Arduino: prints the truth table line', '1 1 0 | 0 1' in pg.inner_text('#arout'), pg.inner_text('#arout')[:120])
    # logic → 74HC chips on a breadboard, with the step-by-step guide
    # logic → breadboard in 2D: chips only (no Arduino), like a printed wiring guide
    go(pg, 'circuit'); pg.evaluate("EC.circuit.load('fa')")
    pg.click('#cbb'); pg.wait_for_timeout(300)
    check('breadboard 2D: opens from → Breadboard', pg.locator('.bb2').is_visible() and pg.inner_text('#b2t') == 'What you need', pg.inner_text('#b2t') if pg.locator('#b2t').count() else '')
    check('breadboard 2D: parts list has the chips and no Arduino', '74HC86' in pg.inner_text('#b2side') and 'MB102' in pg.inner_text('#b2side') and 'No Arduino' in pg.inner_text('#b2side'))
    pg.click('#b2next'); pg.wait_for_timeout(150)
    check('breadboard 2D: Next goes to the power module', 'Power module' in pg.inner_text('#b2t') and pg.locator('.b2psu').count() == 1)
    check('breadboard 2D: later parts are hidden until their step', pg.locator('.b2board .b2ic').count() == 0)
    pg.evaluate("EC.bb2d.go(5)"); pg.wait_for_timeout(150)
    check('breadboard 2D: a chip step marks its holes', pg.locator('.b2board .b2ic').count() == 1 and pg.locator('.b2ring').count() >= 14, str(pg.locator('.b2ring').count()))
    pg.click('#b2prev'); pg.wait_for_timeout(150)
    check('breadboard 2D: Back goes back', pg.locator('.b2board .b2ic').count() == 0)
    pg.click('#b2all'); pg.wait_for_timeout(150)
    check('breadboard 2D: Show all draws every chip and wire', pg.locator('.b2board .b2ic').count() == 3 and pg.locator('.b2w').count() >= 20)
    ok = pg.evaluate("['pg', 'pgc', 'ha', 'fa', 'mux'].map(k => { EC.circuit.load(k); const P = EC.bb2d.plan(); return k + ':' + P.check.ok; }).join(' ')")
    check('breadboard 2D: the wiring gives the drawing\'s truth table (every example)', 'false' not in ok, ok)
    pg.evaluate("EC.circuit.load('fa'); EC.circuit.get().parts.forEach(p => { if (p.t === 'IN' && p.v) EC.circuit.toggle(p.id); })")
    pg.click('#b2x'); pg.click('#cbb'); pg.click('#b2all'); pg.wait_for_timeout(150)
    sws = pg.locator('.b2sw'); sws.nth(0).click(); sws.nth(1).click(); pg.wait_for_timeout(150)
    check('breadboard 2D: DIP switches flip the inputs and the LEDs follow', 'S=0' in pg.inner_text('.b2board') and 'Cout=1' in pg.inner_text('.b2board'), pg.inner_text('.b2board')[-60:])
    check('breadboard 2D: truth table marks the switch row', pg.inner_text('.b2tt tr.on').split() == ['1', '1', '0', '0', '1'], pg.inner_text('.b2tt tr.on'))
    check('breadboard 2D: last step says the wiring was checked', 'Wiring checked' in pg.evaluate("EC.bb2d.plan_.steps[EC.bb2d.plan_.steps.length - 1].d"))
    pg.click('#b2x')
    check('breadboard 2D: closes', not pg.locator('.bb2').is_visible())
    go(pg, 'circuit'); pg.evaluate("EC.circuit.load('fa')")
    pg.evaluate("EC.logic3d.toBreadboard()"); pg.wait_for_function("EC.sim.ready && EC.sim.project.guide && EC.sim.project.parts.some(q => q.t === 'ic')", timeout=15000); pg.wait_for_timeout(1200)
    info = pg.evaluate("({n: EC.sim.bbInfo().n, chips: EC.sim.project.parts.filter(q => q.t === 'ic').map(q => q.p.chip).join(','), steps: EC.sim.project.guide.steps.length, w: EC.sim.project.wires.length})")
    check('logic → breadboard 3D: no Arduino, an MB102 feeds the rails', pg.evaluate("EC.sim.project.bb.mcu") is False and not pg.locator('#arcall').is_visible())
    check('logic → breadboard: 3 chips on a full board', info['n'] == 63 and info['chips'] == '74HC08,74HC32,74HC86', str(info))
    check('logic → breadboard: guide opens at step 0', pg.locator('#arguide').is_visible() and 'Power module' in pg.inner_text('#arguide h4'))
    nshown = lambda: pg.evaluate("EC.sim.project.parts.filter(q => !EC.sim.project.guide.open || q.step == null || q.step <= EC.sim.project.guide.cur).length")
    n0 = nshown(); pg.click('#arguide [data-g=next]'); pg.wait_for_timeout(300)
    check('logic → breadboard: Next places the first chip', nshown() == n0 + 1 and '74HC08' in pg.inner_text('#arguide h4'), pg.inner_text('#arguide h4'))
    pg.click('#arguide [data-g=prev]'); pg.wait_for_timeout(200)
    check('logic → breadboard: Back goes back', 'Power module' in pg.inner_text('#arguide h4'))
    pg.evaluate("EC.sim.guideGo(1)"); pg.wait_for_timeout(200)
    check('logic → breadboard: steps name holes', pg.locator('#arguide .h').count() >= 4)
    pg.click('#arguide [data-g=all]'); pg.wait_for_timeout(500)
    ids = pg.evaluate("EC.sim.project.parts.filter(q => q.t === 'switch').map(q => q.id)")
    rows = []
    for m in range(8):
        for i, sid in enumerate(ids):
            want = (m >> (2 - i)) & 1
            if pg.evaluate(f"EC.sim.project.parts.find(q => q.id === '{sid}').p.on") != want:
                sp = pg.evaluate(f"EC.sim.screenOf('{sid}', 'toggle')"); pg.mouse.click(sp['x'], sp['y']); pg.wait_for_timeout(120)
        pg.wait_for_timeout(120)
        rows.append(pg.evaluate("EC.sim.project.parts.filter(q => q.t === 'led').map(l => EC.sim.level(l.p.pin)).join('')"))
    check('logic → breadboard: the chips give the full adder truth table', rows == ['00', '10', '10', '01', '10', '01', '01', '11'], str(rows))
    # a counter as 74HC74 chips on the 3D bench, then in an Arduino: real clock edges on the simulated switches
    for how in ('toBreadboard', 'toArduino'):
        pg.evaluate("EC.circuit.load('cnt'); EC.circuit.get().parts.forEach(p => { if (p.s) p.s = [0, 0, 0, 0]; })"); pg.evaluate(f"EC.logic3d.{how}()"); pg.wait_for_timeout(1500)
        if how == 'toBreadboard': pg.evaluate("EC.sim.guideAll && EC.sim.guideAll()"); pg.click('#arguide [data-g=all]'); pg.wait_for_timeout(400)
        sid = pg.evaluate("EC.sim.project.parts.filter(q => q.t === 'switch')[0].id"); seen = []
        for k in range(6):
            for b in (1, 0): pg.evaluate(f"EC.sim.flip('{sid}', {b})"); pg.wait_for_timeout(90)
            seen.append(pg.evaluate("EC.sim.project.parts.filter(q => q.t === 'led').slice(0, 4).map(l => EC.sim.project.bb.mcu === false ? EC.sim.level(l.p.pin) : EC.sim.rt.pinOut(l.p.pin) ? 1 : 0).join('')"))
        check(f'logic → {how}: the 4-bit counter counts', seen == ['0001', '0010', '0011', '0100', '0101', '0110'], str(seen))
    go(pg, 'circuit'); pg.evaluate("EC.circuit.load('fa')"); pg.evaluate("EC.logic3d.toBreadboard()"); pg.wait_for_timeout(1500); pg.click('#arguide [data-g=all]'); pg.wait_for_timeout(300)
    # breadboard options and a wire drawn by hand
    pg.click('#arbb'); pg.wait_for_timeout(200)
    for sz in ('mini', 'long', 'half'):
        pg.select_option('[data-bo=size]', sz); pg.wait_for_timeout(250)
        check(f'breadboard: size {sz}', pg.evaluate('EC.sim.bbInfo().n') == {'mini': 17, 'long': 126, 'half': 30}[sz])
    pg.select_option('[data-bo=color]', 'blue'); pg.select_option('[data-bo=style]', 'flat'); pg.wait_for_timeout(250)
    check('breadboard: colour and wire look saved', pg.evaluate("EC.sim.project.bb.color + EC.sim.project.bb.style") == 'blueflat')
    if pg.locator('[data-bo=size]').is_visible(): pg.click('#arbb')
    xz = pg.evaluate("EC.sim.holeXZ('c25')"); pg.evaluate(f"EC.sim.zoomTo({xz[0]}, {xz[1]}, 160)"); pg.wait_for_timeout(300)
    nw = pg.evaluate('EC.sim.project.wires.length')
    a = pg.evaluate("EC.sim.holeScreen('c25')"); b2 = pg.evaluate("EC.sim.holeScreen('h27')")
    pg.mouse.move(a['x'], a['y']); pg.mouse.down()
    for k in range(1, 9): pg.mouse.move(a['x'] + (b2['x'] - a['x']) * k / 8, a['y'] + (b2['y'] - a['y']) * k / 8); pg.wait_for_timeout(25)
    pg.mouse.up(); pg.wait_for_timeout(300)
    last = pg.evaluate("(() => { const w = EC.sim.project.wires; return w.length ? w[w.length - 1].a + '>' + w[w.length - 1].b : ''; })()")
    check('breadboard: press a hole and drag lays a wire', pg.evaluate('EC.sim.project.wires.length') == nw + 1 and last == 'bb:c25>bb:h27', last)
    check('breadboard: the wire joins the two strips', pg.evaluate("(() => { const f = EC.sim.nets.f; return f('S:L25') === f('S:R27'); })()"))
    # undo, redo and delete on the bench
    pg.select_option('#arex', 'blink'); pg.wait_for_timeout(800)
    cnt = lambda: pg.evaluate('EC.sim.project.parts.length')
    n0 = cnt(); pg.evaluate("EC.sim.addPart('led')"); pg.wait_for_timeout(500)
    pid = pg.evaluate('EC.sim.project.parts[EC.sim.project.parts.length - 1].id')
    pg.evaluate(f"EC.sim.select(EC.sim.project.parts.find(q => q.id === '{pid}'))"); pg.wait_for_timeout(200)
    pg.click('#ardel'); pg.wait_for_timeout(500)
    check('sim: Delete removes the selected part', cnt() == n0)
    pg.click('#arundo'); pg.wait_for_timeout(300)
    check('sim: Undo brings it back', cnt() == n0 + 1)
    pg.click('#arundo'); pg.wait_for_timeout(300)
    check('sim: Undo again takes the new part away', cnt() == n0)
    pg.click('#arredo'); pg.wait_for_timeout(300)
    check('sim: Redo adds it again', cnt() == n0 + 1)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    check('sim: Ctrl+Z undoes', cnt() == n0)
    pg.click('#arlogic'); pg.wait_for_timeout(600)
    check('sim: Logic → chips opens the chip breadboard of the Logic screen', pg.locator('.bb2').is_visible() and pg.evaluate('location.hash') == '#circuit')
    pg.click('#b2x'); go(pg, 'sim')
    pg.evaluate("EC.sim.showCode(true)")
    pg.wait_for_selector('#arsrc .cm-content'); pg.evaluate("(() => { const e = document.querySelector('#arsrc'); e.value = 'void setup() {\\n  int x = 5\\n}\\nvoid loop() {}'; e.dispatchEvent(new Event('input')); })()")
    pg.click('#arrun'); pg.wait_for_timeout(400)
    check('sim: compile error with its line', pg.locator('#arerr').is_visible() and 'line 3' in pg.inner_text('#arerr'), pg.inner_text('#arerr'))
    pg.click('#argo'); check('sim: Show goes to the line', 'Ln 3' in pg.inner_text('#arstb'), pg.inner_text('#arstb'))
    pg.wait_for_selector('#arsrc .cm-lintRange-error'); pg.hover('#arsrc .cm-lintRange-error'); pg.click('.cm-diagnosticAction'); check('sim: quick fix adds the ;', 'int x = 5;' in pg.evaluate("document.querySelector('#arsrc').value"))
    def write(q, t, *keys):
        pg.click(q + ' .cm-content'); pg.keyboard.press('Control+a'); pg.keyboard.press('Delete')
        for line in t.split('\n')[:-1]: pg.keyboard.type(line, delay=4); pg.keyboard.press('Enter')
        pg.keyboard.type(t.split('\n')[-1], delay=4)
        for k in keys: pg.wait_for_timeout(300); pg.keyboard.press(k)
        return pg.evaluate("q => document.querySelector(q).value", q)
    a = write('#arsrc', '#include <Ser', 'Tab'); check('sim: header completed inside <>', a == '#include <Servo.h>', a)
    a = write('#arsrc', 'void setup() {\npinMo', 'Tab'); pg.keyboard.type('13, '); pg.wait_for_timeout(300); pg.keyboard.press('Tab'); pg.keyboard.type(');'); a = pg.evaluate("document.querySelector('#arsrc').value"); check('sim: function, value and brackets completed', a == 'void setup() {\n  pinMode(13, OUTPUT);\n}', a)
    check('sim: typed letters light up', pg.locator('#arsrc .cm-light .lit').count() >= 1)
    go(pg, 'lab')
    a = write('#lsrc', 'if 1 > 0\ny = [1 2]\';\nend\nfor', 'Tab'); check('lab: indentation, transpose and the for block', a == "if 1 > 0\n    y = [1 2]';\nend\nfor i = 1:n\n    \nend", a)
    write('#lsrc', 'x = (1 + 2'); pg.keyboard.press('End'); pg.keyboard.press('Backspace'); pg.wait_for_selector('#lsrc .cm-lintRange-error'); check('lab: open bracket marked', pg.inner_text('#lsrc .cm-lintRange-error') == '(')
    a = write('#lsrc', "%% one\nq1 = 11\n%% two\nq2 = 22"); pg.keyboard.press('Control+Enter'); lab_ready(pg); check('lab: Ctrl+Enter runs the section once', pg.inner_text('#lout').count('q2 = 22') == 1 and 'q1 = 11' not in pg.inner_text('#lout'), pg.inner_text('#lout')[-150:])
    n0 = pg.evaluate("document.querySelector('#lsrc').value"); pg.click('#lfiles [data-f="myfun.m"]'); pg.click('#lsrc .cm-content'); m0 = pg.evaluate("document.querySelector('#lsrc').value"); pg.keyboard.press('Control+z'); check('lab: undo stays inside the open file', pg.evaluate("document.querySelector('#lsrc').value") == m0 and m0 != n0)
    go(pg, 'sim')
    pg.click('#arstop') if pg.is_enabled('#arstop') else None

    check('laptop: no page errors', not errs, str(errs[:3]))
    check('laptop: no missing files', not bad, str(bad[:3]))
    c.close()


def screens(browser, base):
    """Mech, robots, PLC, tools and solver additions, theme, accessibility."""
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1366, 'height': 768})
    # limits and integrals in the calculator and in Solve
    def calc(q): pg.fill('#cinp', q); pg.keyboard.press('Enter'); pg.wait_for_timeout(150); return pg.evaluate("[...document.querySelectorAll('#hist .h')].pop().textContent")
    go(pg, 'calc'); R = {q: calc(q) for q in ('lim((1-cos(x))/x^2,x,0)', 'lim(1/x^2,x,0)', 'lim(1/x,x,0-)', 'lim(atan(x),x,inf)', 'lim(1/x,x,0)', 'integ(x^2,x)', 'integ(1/sqrt(x),x,0,1)', 'rank([1,2;2,4])', 'rref([1,2,3;4,5,6])', 'f(x)=x^2+1', 'lim((f(x)-1)/x^2,x,0)')}
    W = {'lim((1-cos(x))/x^2,x,0)': '≈ 0.5', 'lim(1/x^2,x,0)': 'grows without bound', 'lim(1/x,x,0-)': 'falls without bound', 'lim(atan(x),x,inf)': '1.5707963', 'lim(1/x,x,0)': 'does not exist', 'integ(x^2,x)': '+ C', 'integ(1/sqrt(x),x,0,1)': '= 2', 'rank([1,2;2,4])': '= 1', 'rref([1,2,3;4,5,6])': '[1, 0, -1]', 'lim((f(x)-1)/x^2,x,0)': '= 1'}
    for q, w in W.items(): check(f'calculator: {q}', w in R[q], R[q])
    go(pg, 'solve'); pg.click('#v-solve .tabs [data-tab=calc]'); pg.fill('#sf', '1/sqrt(x)'); pg.fill('#sia', '0'); pg.fill('#sib', '1'); pg.click('#sgo'); pg.wait_for_timeout(300); check('solve: ∫ 1/√x from 0 to 1 is 2', 'from 0 to 1 = 2' in pg.inner_text('#sout'), pg.inner_text('#sout')[:300])
    pg.fill('#sf', '(x-sin(x))/x^3'); pg.fill('#sx0', '0'); pg.click('#sgo'); pg.click('#slim'); pg.wait_for_timeout(500); check('limits: the steps open in Calculus', 'pital' in pg.inner_text('#v-calculus') and '0.166667' in pg.inner_text('#v-calculus'))
    # the notes of the outside testers: units, digits, overflow, one angle system for calculus
    go(pg, 'calc')
    for q, w in {'60 mph to km/h': '96.56064', '1 knot to m/s': '0.5144444', '1 slug to kg': '14.5939', '1450 rpm to rad/s': '151.8436', '\u0661\u0662\u0663+\u0661': '124', '\u0663\u066b\u0665*\u0662': '= 7', '100 °C to °F': '212', '1e308*10': '10^309', 'factorial(171)': '1.2410180', 'exp(1000)': '10^434', '-10^400': '−1 × 10^400',
                 'log(0)': 'the logarithm goes to −∞', '1/0': 'Division by zero', '1/sin(0)': 'Division by zero', '1,5+1': '1.5.', '5,000*2': 'without a mark: 5000', '100 C to F': '°C to °F', '1 furlong to m': 'not a unit', 'par(1000,2200)': '687.5'}.items(): r = calc(q); check(f'calculator: {q}', w in r, r)
    pg.click('#angle')
    for q, w in {'sin(30)': '0.5', 'lim(sin(x)/x,x,0)': '= 1', 'integ(sin(x),x,0,pi)': '= 2', 'deriv(sin(x),x,pi)': '−1'}.items(): r = calc(q); check(f'calculator in DEG: {q}', w in r and (q[0] == 's' or 'radians' in r), r)
    go(pg, 'solve'); pg.click('#v-solve .tabs [data-tab=calc]'); pg.fill('#sf', 'x^2*sin(x)'); pg.fill('#sx0', '1'); pg.click('#sgo'); pg.wait_for_timeout(400); r = pg.inner_text('#sout')
    check('solve in DEG: one angle system', 'f(1) = 0.84147' in r and ': 0.841471' in r and 'radians' in r, r); check('solve: the fourth derivative is short', '− 12) − 8·x·cos(x)' in r, r); check('solve: derivative steps', 'product rule' in pg.inner_text('#sdst').lower(), pg.inner_text('#sdst'))
    pg.click('#angle'); pg.click('#v-solve .tabs button >> nth=0'); pg.fill('#seq', ''); pg.click('#sgo'); check('solve: an empty box asks for an equation', 'Write an equation' in pg.inner_text('#sout'))
    check('dock: every name fits', pg.evaluate("[...document.querySelectorAll('#dock button')].every(b => { const g = document.createRange(); g.selectNodeContents(b); const r = g.getBoundingClientRect(), d = document.querySelector('#dock').getBoundingClientRect(); return !r.width || r.right <= d.right - 3; })"))
    # circuits: moving charge, switches that open and close
    go(pg, 'elec'); pg.evaluate("() => { EC.elec.load('nodal'); document.querySelector('#etabs [data-m=nodal]').click(); }"); pg.wait_for_timeout(400)
    fl = lambda: pg.evaluate("() => { const s = EC.elec.flow(); return {on: s.on, n: s.L.filter(l => l.was === 'mv').length, all: s.L.length, off: [...document.querySelectorAll('#eflow .d')].map(e => e.getAttribute('stroke-dashoffset')).join()}; }")
    a = fl(); pg.wait_for_timeout(250); b = fl(); check('circuits: charges move on every line', a['n'] == a['all'] > 4 and a['off'] != b['off'], str(a)[:200])
    pg.evaluate("() => { EC.elec.load('rcc'); document.querySelector('#etabs [data-m=nodal]').click(); }"); pg.wait_for_timeout(400); check('circuits: open switch, nothing moves', fl()['n'] == 0 and 'rotate(-47' in (pg.get_attribute('#esvg .blade', 'transform') or ''))
    x, y = pg.evaluate("() => { const p = EC.elec.get().parts.find(q => q.lab === 'S1'); return EC.elec.toScreen(p.x, p.y); }"); pg.mouse.click(x, y); pg.wait_for_timeout(600); check('circuits: tap closes the switch and the capacitor charges', fl()['n'] == 2 and pg.evaluate("EC.elec.get().parts.find(q => q.lab === 'S1').closed") is True and pg.inner_text('#eflt').startswith('t ='), str(fl()))
    pg.click('#efab [data-a=sw]'); pg.wait_for_timeout(500); check('circuits: open again, the charge stays', fl()['n'] == 0 and '+' in pg.evaluate("[...document.querySelectorAll('#eglow .plate')].map(e => e.textContent).join('')")); pg.click('#efldir'); check('circuits: electrons or current', pg.inner_text('#efldir') == 'Current'); pg.click('#efldir')
    pg.click('#eflon'); check('circuits: flow can be stopped', pg.locator('#eflow').is_hidden()); pg.click('#eflon')
    pg.click('#eundo'); pg.click('#eundo'); check('circuits: a switch can be undone', pg.evaluate("EC.elec.get().parts.find(q => q.lab === 'S1').closed") is False)
    # experiments of the calculator screens
    for app in ('ecalc', 'mecha', 'materials', 'calculus', 'linalg', 'solve', 'robo', 'plc', 'db'):
        go(pg, app); ks = pg.evaluate("a => Object.keys(EC.livelab.LAB[a])", app); bad = []
        for k in ks:
            pg.evaluate("([a, k]) => (EC.labs[a] || EC.sheets[a].labs)(k)", [app, k]); pg.wait_for_timeout(50)
            if not pg.evaluate("() => { const v = document.querySelector('.view.act'), m = v.querySelector('.mstage'); return m.offsetHeight > 100 && m.querySelector('.mvg').innerHTML.length > 200 && v.querySelector('.mout2').children.length > 0 && v.querySelector('.mwork .eq') && v.querySelector('.msay').textContent.length > 0 && !v.querySelector('.msay.bad.none'); }"): bad.append(k)
        check(f'{app}: {len(ks)} experiments show a drawing, results and steps', len(ks) > 3 and not bad, str(bad))
    go(pg, 'ecalc'); pg.evaluate("EC.sheets.ecalc.labs('ohm')"); pg.wait_for_timeout(100); A = '.view.act .mstage .mvg'; a = pg.inner_html(A); pg.wait_for_timeout(200); check('experiments: it moves', pg.inner_html(A) != a)
    pg.evaluate("() => { const i = document.querySelector('.view.act .msl input[data-c=R]'); i.value = 6; i.dispatchEvent(new Event('input', {bubbles: true})); }"); pg.wait_for_timeout(150); check('experiments: a slider changes the answer and ticks the task', '2 A' in pg.inner_text('.view.act .mout2').replace(chr(10), ' ') and pg.locator('.view.act .mtasks li.ok').count() == 1)
    pg.click('.view.act [data-l=open]'); pg.wait_for_timeout(200); check('experiments: values open in the calculator', pg.locator('#ecform').is_visible() and pg.input_value('#ecform [data-k=R]') == '6'); pg.click('.view.act .shbar button:has-text("See it move")'); pg.wait_for_timeout(150); check('experiments: and back', pg.locator('.view.act .mstage').is_visible())
    # Solve, Robots, PLC, Database: the experiments are one more tab; a value opened there arrives on the screen itself
    go(pg, 'solve'); pg.click('#v-solve .labt'); pg.wait_for_timeout(80); check('experiments tab: hides the screen behind it', pg.locator('#v-solve .mstage').is_visible() and not pg.locator('#sbody').is_visible() and pg.locator('#v-solve [role=tab][aria-selected=true]').count() == 1)
    pg.click('#v-solve [data-tab=mat]'); pg.wait_for_timeout(80); check('experiments tab: any other tab leaves it', pg.locator('#mlist').is_visible() and not pg.locator('#v-solve .mgpage').is_visible()); pg.click('#v-solve .labt'); pg.wait_for_timeout(50); pg.click('#v-solve [data-tab=mat]'); pg.wait_for_timeout(50); check('experiments tab: also back to the same one', pg.locator('#mlist').is_visible())
    lab = lambda a, k: (go(pg, a), pg.evaluate('([a, k]) => EC.labs[a](k)', [a, k]), pg.wait_for_timeout(60), pg.click(f'#v-{a} [data-l=open]'), pg.wait_for_timeout(500))
    lab('solve', 'quad'); check('experiments: quadratic opens in Solve', pg.locator('#sout').is_visible() and '3' in pg.inner_text('#sout') and '-2' in pg.input_value('#seq').replace('- 2', '-2'), pg.inner_text('#sout')[:80])
    lab('solve', 'circ'); check('experiments: line and circle open in Systems', '3.087' in pg.inner_text('#sout'), pg.inner_text('#sout')[:120]); lab('solve', 'tayl'); check('experiments: Taylor opens in Calculus', pg.input_value('#sf') == 'sin(x)'); lab('solve', 'shape'); check('experiments: the matrix opens', pg.locator('#mlist input').first.input_value() == '[1.5, 0.5; 0, 1]')
    lab('robo', 'tri'); check('experiments: tricycle opens in Robots', pg.locator('#rsum').is_visible() and '1.732' in pg.inner_text('#rsum'), pg.inner_text('#rsum')[:120])
    for k in pg.evaluate("Object.keys(EC.livelab.LAB.robo)"): lab('robo', k); check(f'experiments: robot “{k}” opens without an error', pg.locator('#rsum b').count() > 0 and pg.locator('#rsum .err').count() == 0)
    lab('plc', 'seal'); check('experiments: the program opens in the ladder', 'XIC O0' in pg.input_value('#psrc') and pg.locator('#psrc').is_visible()); lab('plc', 'pid'); check('experiments: gains open in PID', pg.input_value('#pform [data-k=Kp]') == '1' and pg.locator('#pform').is_visible())
    lab('db', 'join'); pg.wait_for_timeout(1500); check('experiments: the join runs in SQL', pg.locator('#qout').is_visible() and 'Omar' in pg.inner_text('#qout') and 'Hany' not in pg.inner_text('#qout'), pg.inner_text('#qout')[:120]); pg.evaluate("EC.database.undo()"); check('experiments: Undo brings the old script back', 'Hany' not in pg.evaluate("EC.database.state.script"))
    # written questions of the other subjects
    for app in ('materials', 'linalg', 'mecha', 'ecalc'):
        go(pg, app); r = pg.evaluate('''a => { const bad = []; let n = 0; for (const t of Object.keys(EC.written.ALL[a])){ EC.sheets[a].written(t); const h = document.querySelector('.view.act .mwr'); h.querySelectorAll('.wq').forEach(d => { d.open = true; }); for (const q of EC.written.ALL[a][t]){ EC.sheets[a].written(t, q.id); const d = document.querySelector(`[data-id="${q.id}"]`); d.querySelector('[data-w=a]').click(); n++; if (!d.querySelector('.wst') || !d.offsetHeight || /undefined|NaN|\\{\\{/.test(d.textContent) || document.querySelector('.view.act .mstage')?.offsetHeight) bad.push(q.id); } } return [n, bad]; }''', app); check(f'{app}: {r[0]} written questions open with their solutions', r[0] > 10 and not r[1], str(r[1]))
    pg.evaluate("EC.sheets.ecalc.written('dc', 'ecalc.dc.t1')"); wq = pg.locator('.wq[data-id="ecalc.dc.t1"]'); wq.locator('.wck input').fill('12'); wq.locator('.wck button').click(); check('written: Right, without the cheer of Machine Design', wq.locator('.wres').inner_text() == 'Right.' and pg.locator('.bravo').count() == 0)
    pg.evaluate("EC.sheets.linalg.written('mat', 'linalg.mat.r2')"); check('written: matrices are drawn in the question', pg.locator('.wq[data-id="linalg.mat.r2"] .wp .mx td').count() == 9)
    go(pg, 'materials'); pg.evaluate("EC.sheets.materials.labs('stress')"); pg.wait_for_timeout(100); check('written: also under the experiment of the lesson', pg.locator('.view.act .mstage').is_visible() and pg.locator('.view.act .mwr .wq').count() >= 3)
    go(pg, 'graph'); pg.click('#grun'); pg.wait_for_timeout(400); a = pg.evaluate("document.querySelector('#grn text').textContent"); pg.wait_for_timeout(300); check('graph: the ball runs along the curve', 'slope' in a and a != pg.evaluate("document.querySelector('#grn text').textContent"), a); pg.click('#grun'); check('graph: and stops', pg.locator('#grn').is_hidden())
    # machine design: the cheer
    go(pg, 'mech'); pg.evaluate("EC.sheets.mech.learn(); "); pg.click('#v-mech [data-mv=test]'); pg.click('#v-mech [data-mode=quiz]'); pg.wait_for_timeout(100)
    pg.evaluate("() => { const q = EC.sheets.mech.quiz(); [...document.querySelectorAll('#v-mech .exopt')].find(b => b.dataset.o === q.right).click(); }"); check('mech: BRAVO JOJOO!! on a right answer', pg.locator('.bravo b').inner_text() == 'BRAVO JOJOO!!' and 'BRAVO JOJOO!!' in pg.inner_text('#v-mech .mfb'))
    pg.click('#v-mech [data-nq]'); pg.evaluate("() => { document.querySelectorAll('.bravo').forEach(e => e.remove()); const q = EC.sheets.mech.quiz(); [...document.querySelectorAll('#v-mech .exopt')].find(b => b.dataset.o !== q.right).click(); }"); check('mech: no cheer on a wrong one', pg.locator('.bravo').count() == 0)
    # machine design: an example fills results
    go(pg, 'mech'); pg.click('[data-mv=solve]')
    opts = pg.eval_on_selector_all('#mex option', 'o => o.map(x => x.value).filter(Boolean)')
    if opts:
        pg.select_option('#mex', opts[0])
        pg.wait_for_timeout(400)
    check('mech: results shown', pg.inner_text('#mres').strip() != '')

    # mobile robots: every topic solves its first example and draws
    go(pg, 'robo')
    for it in pg.eval_on_selector_all('#ritems [data-i]', 'b => b.map(x => x.dataset.i)'):
        pg.click(f'#ritems [data-i="{it}"]')
        pg.select_option('#rex', '0'); pg.wait_for_timeout(150)
        check(f'robo {it}: solved + drawn', pg.inner_text('#rres').strip() != '' and pg.locator('#rdraw svg').count() == 1 and not pg.locator('#rsum .err').count(), pg.inner_text('#rsum')[:120])
    pg.click('#ritems [data-i="diffFwd"]'); pg.fill('#rform [data-k="VL"]', '0.4'); pg.fill('#rform [data-k="VR"]', '0.6'); pg.fill('#rform [data-k="L"]', '0.5'); pg.wait_for_timeout(150)
    check('robo: v = 0.5, R = 1.25', '0.5' in pg.inner_text('#rsum') and '1.25' in pg.inner_text('#rsum'), pg.inner_text('#rsum'))
    t0 = pg.get_attribute('#rbot', 'transform'); pg.click('#rplay'); pg.wait_for_timeout(500)
    check('robo: ▶ Drive moves the robot', pg.get_attribute('#rbot', 'transform') != t0)
    pg.click('#ritems [data-i="mobility"]'); pg.select_option('#rform [data-k="preset"]', 'omni3'); pg.wait_for_timeout(150)
    check('robo: omni is holonomic δm 3', 'holonomic' in pg.inner_text('#rsum').lower() and pg.evaluate("EC.robocalc.mobility({wheels: EC.robocalc.ROBOTS.omni3.wheels}).ans.dm") == 3)
    pg.fill('#rform [data-k="wheels"]', 'bogus, 1, 2'); pg.wait_for_timeout(150)
    check('robo: bad wheel type explained', 'Wheel type' in pg.inner_text('#rsum'))

    # PLC: ladder from the book, inputs, timers, PID, calculators
    go(pg, 'plc')
    pg.click('#ptabs [data-t="lad"]')
    pg.evaluate("EC.plc.load(EC.plc.PRESETS[0][1])")
    check('plc: ladder drawn', pg.locator('#pld svg.plad').count() == 1 and pg.locator('#pins [data-in]').count() == 3)
    pg.click('#pins [data-in="1"]'); pg.click('#pins [data-in="2"]'); pg.wait_for_timeout(100)
    check('plc: I1·I2 starts the motor', pg.evaluate("EC.plc.get('O1')") == 1 and pg.locator('#pouts .plamp.on').count() == 1)
    pg.click('#pins [data-in="1"]'); pg.wait_for_timeout(100)
    check('plc: opening I1 stops it', pg.evaluate("EC.plc.get('O1')") == 0)
    box = pg.locator('#pins [data-in="3"]').bounding_box(); pg.mouse.move(box['x'] + 10, box['y'] + 10); pg.mouse.down(); pg.wait_for_timeout(80)
    held = pg.evaluate("EC.plc.get('O1')"); pg.mouse.up(); pg.wait_for_timeout(80)
    check('plc: manual pushbutton is momentary', held == 1 and pg.evaluate("EC.plc.get('O1')") == 0)
    check('plc: truth table for a combinational program', pg.locator('#pexp table').count() == 1)
    pg.click('#pld rect.phit[data-addr="I1"] >> nth=0'); pg.wait_for_timeout(80)
    check('plc: clicking a contact toggles its input', pg.get_attribute('#pins [data-in="1"]', 'aria-pressed') == 'true')
    pg.evaluate("EC.plc.load('XIC I0 TON T0 1\\nXIC T0.DN OTE O0')"); pg.click('#pins [data-in="0"]')
    pg.click('#prun'); pg.wait_for_timeout(1500); pg.click('#prun')
    check('plc: TON done after 1 s of running', pg.evaluate("EC.plc.get('O0')") == 1 and pg.locator('#ptc table').count() == 1)
    pg.fill('#psrc', 'XIC I1 OTE'); pg.wait_for_timeout(450)
    check('plc: syntax error shown', 'OTE needs' in pg.inner_text('#perr'))
    pg.click('#ptabs [data-t="pid"]'); pg.select_option('#pex', '1'); pg.wait_for_timeout(200)
    check('plc: P control shows its offset', pg.locator('#pplot svg').count() == 1 and 'Steady-state error' in pg.inner_text('#psum'))
    pg.click('#ptabs [data-t="calc"]'); pg.fill('#c4ma', '16'); pg.wait_for_timeout(100)
    check('plc: 16 mA = 75 %', '75 %' in pg.inner_text('#c4o'), pg.inner_text('#c4o'))
    check('plc: 8K × 16 bits', '131,072' in pg.inner_text('#cmo'))
    pg.click('#ptabs [data-t="lad"]')

    # calculator: errors in plain words, variables panel
    go(pg, 'calc')
    for q, want in (('5 m + 2', 'plain number'), ('5 V * 2 A to m', 'power'), ('2*(3+', 'not finished'), ('foo+1', 'not defined'), ('[1,2;3,4]*[1,2,3]', '2 columns')):
        pg.fill('#cinp', q); pg.press('#cinp', 'Enter'); check(f'calc: {q} explained', want in pg.locator('#hist .a').last.inner_text(), pg.locator('#hist .a').last.inner_text())
    pg.fill('#cinp', 'Rx = 4.7'); pg.press('#cinp', 'Enter'); pg.click('#cvars summary'); check('calc: variables listed', 'Rx = 4.7' in pg.inner_text('#cvl')); pg.click('#cvl [data-vd="Rx"]'); check('calc: variable removed', 'Rx' not in pg.inner_text('#cvl')); pg.click('#cvars summary')
    # the calculus cards and the same rules typed in the calculator
    pg.evaluate("EC.go('solve'); document.querySelector('#v-solve [data-tab=calc]').click()")
    pg.fill('#sif', 'x*log(x)'); pg.click('#sigo'); check('solve: antiderivative with steps', 'ln(10)' in pg.inner_text('#siout') and pg.locator('#sisteps .st').count() >= 4, pg.inner_text('#siout'))
    pg.fill('#sif', 'e^(x^2)'); pg.click('#sigo'); check('solve: an integral with a named special function', 'erfi' in pg.inner_text('#siout'), pg.inner_text('#siout')); pg.fill('#sif', 'x^x'); pg.click('#sigo'); check('solve: an integral outside the rules says so', 'even scientists' in pg.inner_text('#siout'), pg.inner_text('#siout'))
    pg.fill('#snn', '4'); pg.select_option('#snm', 'simpson'); pg.click('#sngo'); check('solve: Simpson with its table', '0.3333' in pg.inner_text('#snout') and pg.locator('#sntable tbody tr').count() == 5, pg.inner_text('#snout'))
    bad = pg.evaluate("""() => { const E = EC.evaluate, bad = [], near = (q, w) => { let r; try { r = E(q); } catch (e){ return bad.push(q + ': ' + e.message); } if (!(Math.abs(r - w) < 1e-9)) bad.push(q + ' = ' + r); };
      near('riemann(x^2, x, 0, 1, 4)', .21875); near('riemann(x^2, x, 0, 1, 4, midpoint)', .328125); near('trapz(x^2, x, 0, 1, 4)', .34375); near('simpson(x^2, x, 0, 1, 4)', 1 / 3); near('integ(x^2, x, 0, 3)', 9);
      try { E('trapz(x^2, x, 0, 1)'); bad.push('missing n'); } catch (e){ if (!/number of parts/.test(e.message)) bad.push(e.message); }
      E('Rk = 4'); if (E('integ(Rk*x, x)') !== '2*x^2') bad.push('variable: ' + E('integ(Rk*x, x)')); EC.scope.delete('Rk'); return bad; }""")
    check('calc: sums and antiderivatives typed in', not bad, str(bad)); pg.evaluate("EC.go('calc')")
    # links from the calculator to the screens that print the working
    pg.fill('#cinp', 'integ(t*sin(t), t)'); pg.press('#cinp', 'Enter'); pg.locator('#hist [data-go]').last.click()
    check('calc: “the steps” opens the same integral', pg.input_value('#sif') == 'x * sin(x)' and 'cos(x)' in pg.inner_text('#siout'), pg.input_value('#sif') + ' ' + pg.inner_text('#siout'))
    pg.click('#v-solve [data-tab=sys]'); pg.fill('#ssys', '2x+y=5\nx-y=1'); pg.click('#sgo'); pg.locator('#sout button', has_text='Cramer').click()
    check('solve: Cramer’s rule button', pg.evaluate("/Δ₁/.test(document.querySelector('#v-linalg').textContent)"))
    pg.evaluate("EC.go('ecalc'); EC.sheets.ecalc.calc()"); pg.get_by_text('AC in the circuit solver').click(); check('electrical: link to the AC solver', pg.get_attribute('#etabs [data-m=ac]', 'aria-selected') == 'true')
    pg.evaluate("EC.go('calc')")
    # log is base 10, ln is natural, and calculus keeps the natural log inside
    bad = pg.evaluate("""() => { const E = EC.evaluate, L2 = Math.LN2, bad = [], near = (q, w) => { let r; try { r = E(q); } catch (e){ return bad.push(q + ': ' + e.message); } if (!(Math.abs(r - w) < 1e-9 * (1 + Math.abs(w)))) bad.push(q + ' = ' + r + ', not ' + w); };
      near('log(100)', 2); near('ln(e^3)', 3); near('log(8, 2)', 3); near('deriv(2^x, x, 1)', 2 * L2); near('deriv(ln(x), x, 2)', .5); near('deriv(log(x), x, 2)', .5 / Math.LN10); near('deriv(x^x, x, 2)', 4 * (L2 + 1)); near('deriv(log(x, 2), x, 2)', .5 / L2); near('deriv(log10(x), x, 2)', .5 / Math.LN10); near('deriv(x*ln(x), x, 3)', Math.log(3) + 1);
      near('integ(ln(x), x, 1, e)', 1); near('avg(1, 2, 6)', 3); near('stdev(1, 2, 3)', 1); near('fact(5)', 120); near('(-8)^(1/3)', -2); near('10% of 250', 25); near('det(inv([1e-9, 0; 0, 1e6]))', 1000);
      const s = E('deriv(ln(x)*x, x)'); if (/log/.test(s) || !/ln/.test(s)) bad.push('derivative text: ' + s); try { E('inv([1, 2; 2, 4])'); bad.push('singular inverse'); } catch (e){}
      if (!/1\\.609/.test(JSON.stringify(EC.reco.work('ln(5)')))) bad.push('notes ln(5)'); return bad; }""")
    check('calc: logs, derivatives and helpers', not bad, str(bad))
    pg.fill('#cinp', 'log(x) = 2'); pg.press('#cinp', 'Enter'); check('calc: log(x) = 2 gives 100', '100' in pg.locator('#hist .a').last.inner_text(), pg.locator('#hist .a').last.inner_text())
    pg.fill('#cinp', 'e^x = 5'); pg.press('#cinp', 'Enter'); check('calc: exact answer written with ln', 'ln(5)' in pg.locator('#hist .a').last.inner_text(), pg.locator('#hist .a').last.inner_text())
    js = lambda q: pg.evaluate('q => document.querySelector(q).click()', q)  # the on-screen keypad may cover a button
    # solver: widen the range, Taylor with remainder
    go(pg, 'solve'); js('#v-solve [data-tab="eq"]'); pg.fill('#seq', 'e^(x/50) = 20'); js('#sgo'); check('solve: exact root with worked steps', '149.78' in pg.inner_text('#sout') and pg.locator('#seqst .st').count() >= 2, pg.inner_text('#sout')); pg.fill('#seq', 'x + e^(x/50) = 170'); pg.fill('#sa', '0'); pg.fill('#sb', '5'); js('#sgo'); check('solve: says no root here', 'No real root' in pg.inner_text('#sout')); js('#swide'); pg.wait_for_timeout(200); js('#swide'); pg.wait_for_timeout(300); check('solve: wider range finds it', '149.93' in pg.inner_text('#sout'), pg.inner_text('#sout'))
    pg.fill('#seq', 'x = cos(x)'); js('#sgo'); pg.wait_for_timeout(200); check('solve: Newton’s steps', '0.7390851' in pg.inner_text('#seqst') and pg.locator('#seqst .frc').count() >= 4)
    js('#v-solve [data-tab="calc"]'); pg.fill('#sf', 'e^x'); pg.fill('#sx0', '0'); pg.select_option('#stn', '4'); pg.fill('#stx', '1'); js('#sgo'); t = pg.inner_text('#sout'); check('solve: Taylor and remainder', '5 non-zero terms' in t and '2.70833' in t and '0.00995' in t, t); check('solve: copy and print', pg.locator('#v-solve .shbar').is_visible())
    # tools
    tb = lambda k: js(f'#v-tools [data-tab="{k}"]')
    go(pg, 'tools'); tb('base'); pg.fill('#bv', '-128'); t = pg.inner_text('#bout'); check('tools: signed range', '-128 … 127' in t and '0 … 255' in t and '1000 0000  = -128' in t, t)
    tb('kmap'); pg.click('#tbody [data-n="5"]'); [pg.click(f'#tbody [data-m="{m}"]') for m in (0, 2, 16, 18)]; check('tools: 5-variable K-map', "F = B′C′E′" in pg.inner_text('#tbody .res').replace('·', ''), pg.inner_text('#tbody .res')[:200]); check('tools: 32 cells', pg.locator('#tbody [data-m]').count() == 32)
    tb('table'); pg.fill('#tf', 'x^2'); pg.fill('#ts', '1'); pg.fill('#tstep', '1'); pg.fill('#tn', '3'); pg.fill('#tm', '1.1, 4, 8.1'); js('#tgo'); check('tools: measured against calculated', all(x in pg.inner_text('#tout') for x in ('10.00', '-10.00')), pg.inner_text('#tout'))
    with pg.expect_download() as dl: js('#txlsx')
    import zipfile; z = zipfile.ZipFile(dl.value.path()); check('tools: xlsx file is sound', z.testzip() is None and '<v>8.1</v>' in z.read('xl/worksheets/sheet1.xml').decode())
    tb('units'); check('tools: every unit converts', pg.evaluate("() => { const c = document.querySelector('#ucat'), bad = []; [...c.options].forEach(o => { c.value = o.value; c.dispatchEvent(new Event('change')); if (/not found|NaN|undefined|null/.test(document.querySelector('#uout').textContent + document.querySelector('#uall').textContent)) bad.push(o.value); }); return bad; }") == []); check('tools: electrical quantities', all(x in pg.inner_text('#ucat') for x in ('Voltage', 'Capacitance', 'Charge')))
    tb('res'); js('[data-nb="5"]'); pg.fill('#rv', '4.99k'); check('tools: five bands', 'Yellow – White – White – Brown – Brown' in pg.inner_text('#rout'), pg.inner_text('#rout')); js('[data-nb="4"]'); pg.fill('#rv', '4.7k'); check('tools: four bands', 'Yellow – Violet – Red – Gold' in pg.inner_text('#rout'), pg.inner_text('#rout'))
    pg.fill('#rv', '4k7'); check('tools: 4k7', 'Yellow – Violet – Red' in pg.inner_text('#rout')); pg.fill('#rv', '4.7k')
    tb('const'); pg.fill('#tk', '400'); check('tools: thermal voltage at 400 K', '0.034469' in pg.inner_text('#tbody')); pg.fill('#tk', '300')
    # graph: readout under the mouse, picture; shortcuts window; logic share bar
    go(pg, 'graph'); bb = pg.locator('#gcv').bounding_box(); pg.mouse.move(bb['x'] + bb['width'] / 2 + 30, bb['y'] + bb['height'] / 2 - 25); pg.wait_for_timeout(200); check('graph: value under the mouse', 'y1(' in pg.inner_text('#gtip'), pg.inner_text('#gtip'))
    with pg.expect_download() as dl: pg.click('#gpng')
    check('graph: picture saved', os.path.getsize(dl.value.path()) > 3000)
    pg.click('#keysb'); check('shortcuts window', 'Undo / redo' in pg.inner_text('.keyw')); pg.keyboard.press('Escape'); check('shortcuts closes', pg.locator('.keyw').count() == 0)
    go(pg, 'circuit'); check('logic: copy and print', pg.locator('#tt .shbar').is_visible())

    # theme toggle keeps the browser bar colour in step, contrast stays AA
    go(pg, 'solve')
    for theme in ('dark', 'light'):
        if pg.evaluate('EC.theme()') != theme:
            pg.click('#theme')
            pg.wait_for_timeout(250)
        meta = pg.get_attribute('#themecolor', 'content')
        check(f'theme {theme}: data-theme', pg.evaluate('document.documentElement.dataset.theme') == theme)
        check(f'theme {theme}: theme-color', meta == ('#f3f2ed' if theme == 'light' else '#040507'), meta)
        cr = contrast(pg, '#sgo')
        check(f'theme {theme}: primary button contrast >= 4.5', cr >= 4.5, f'{cr:.2f}')

    # accessibility: names on visible controls, skip link first, focus ring
    for a in APPS:
        go(pg, a)
        nameless = pg.evaluate("""() => [...document.querySelectorAll('button,[role=button],select,input:not([type=hidden])')]
          .filter(e => e.offsetWidth && !e.closest('[aria-hidden=true]'))
          .filter(e => !(e.getAttribute('aria-label') || e.title || e.textContent.trim() || e.labels?.length || e.placeholder))
          .map(e => e.outerHTML.slice(0, 60))""")
        check(f'{a}: every control has a name', not nameless, str(nameless[:3]))
    pg.goto(base + '#elec')
    pg.reload()
    pg.wait_for_load_state('networkidle')
    pg.keyboard.press('Tab')
    check('a11y: first Tab is skip link', pg.evaluate('document.activeElement.className') == 'skip')
    pg.keyboard.press('Enter')
    check('a11y: skip link focuses main', pg.evaluate('document.activeElement.id') == 'main')
    check('a11y: skip link keeps the route', pg.evaluate('location.hash') == '#elec')
    pg.keyboard.press('Tab')
    ring = pg.evaluate('getComputedStyle(document.activeElement).outlineStyle')
    check('a11y: visible focus ring', ring not in ('none', ''), ring)

    check('laptop: no page errors', not errs, str(errs[:3]))
    check('laptop: no missing files', not bad, str(bad[:3]))
    c.close()


def sheets(browser, base):
    """Formula calculators, linear algebra and practice."""
    ctx, pg, errs, _ = open_page(browser, base, viewport={'width': 1280, 'height': 800})
    # every example of the formula calculators, on every screen
    bad = pg.evaluate("""() => { const bad = []; for (const [n, S] of Object.entries(EC.sheets)){ EC.go(n); const v = document.querySelector('#v-' + n); for (const [t, T] of Object.entries(S.P)) for (const i of T.items) i.ex.forEach((e, k) => { const x = S.solveWith(t, i.id, {...e[1]}), h = v.querySelector('.eout').textContent; if (v.querySelector('.msum .err') || !h || /NaN|undefined/.test(x + h)) bad.push(n + '/' + i.id + '/' + k + ': ' + x.slice(0, 80)); const m = v.querySelector('.mout'); if (m.scrollWidth > m.clientWidth + 1) bad.push('too wide ' + n + '/' + i.id); }); } return bad; }""")
    check('calculators: every example solves and fits', not bad, str(bad)[:400])
    go(pg, 'ecalc'); pg.evaluate('EC.sheets.ecalc.calc()'); pg.click('#ectabs [data-t="dc"]'); pg.click('#ecitems [data-i="ohm"]'); [pg.fill(f'#ecform [data-k="{k}"]', '') for k in 'VIRPt']; pg.fill('#ecform [data-k="R"]', '4.7k'); pg.fill('#ecform [data-k="I"]', '2m'); pg.wait_for_timeout(250)
    check('electrical: prefixes are read', '9.4' in pg.inner_text('#ecsum') and 'mW' in pg.inner_text('#ecsum'), pg.inner_text('#ecsum'))
    pg.fill('#ecform [data-k="I"]', ''); pg.wait_for_timeout(250); check('electrical: missing value explained', 'exactly two' in pg.inner_text('#ecsum'), pg.inner_text('#ecsum'))
    go(pg, 'mech'); pg.evaluate("() => { const S = EC.sheets.mech, t = Object.keys(S.P).find(k => S.P[k].items.some(i => i.draw === 'group')), i = S.P[t].items.find(q => q.draw === 'group'); S.solveWith(t, i.id, {...i.ex[0][1]}); }")
    n0 = pg.evaluate("EC.sheets.mech.read().pts.length"); pg.click('.mplace [data-pl]'); pg.locator('#mdraw svg').scroll_into_view_if_needed(); bb = pg.locator('#mdraw svg').bounding_box(); pg.mouse.click(bb['x'] + bb['width'] * .6, bb['y'] + bb['height'] * .5); pg.wait_for_timeout(150)
    n1 = pg.evaluate("EC.sheets.mech.read().pts.length"); check('mech: a tap adds a fastener', n1 == n0 + 1, f'{n0} -> {n1}')
    cc = pg.locator('#mdraw svg circle').last.bounding_box(); pg.mouse.click(cc['x'] + cc['width'] / 2, cc['y'] + cc['height'] / 2); pg.wait_for_timeout(150); check('mech: a tap on a fastener removes it', pg.evaluate("EC.sheets.mech.read().pts.length") == n0)
    pg.evaluate("() => { const S = EC.sheets.mech, i = S.P.weld.items.find(q => q.draw === 'weld'); S.solveWith('weld', i.id, {...i.ex[0][1]}); }"); n0 = pg.evaluate("EC.sheets.mech.read().lines.length"); pg.locator('#mdraw svg').scroll_into_view_if_needed(); bb = pg.locator('#mdraw svg').bounding_box()
    pg.mouse.move(bb['x'] + bb['width'] * .5, bb['y'] + bb['height'] * .35); pg.mouse.down(); pg.mouse.move(bb['x'] + bb['width'] * .5, bb['y'] + bb['height'] * .65, steps=4); pg.mouse.up(); pg.wait_for_timeout(150); check('mech: a drag adds a weld line', pg.evaluate("EC.sheets.mech.read().lines.length") == n0 + 1); pg.click('.mplace [data-pl]')

    # search everything, course calculators, the machine-design drawings
    go(pg, 'calc'); pg.click('#findb'); pg.fill('#fq', 'thevenin'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200); check('search: opens a circuit method', pg.locator('#v-elec.act #etabs [data-m=thevenin][aria-selected=true]').count() == 1)
    pg.keyboard.press('Control+k'); pg.fill('#fq', 'beam reac'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200); check('search: opens a calculator', pg.locator('#v-materials.act #mtform, #v-materials.act .mside').count() >= 1, pg.evaluate("document.querySelector('.view.act').id"))
    pg.keyboard.press('Control+k'); pg.fill('#fq', 'qqqq'); check('search: says when nothing fits', 'Nothing called' in pg.inner_text('#fl')); pg.keyboard.press('Escape'); check('search: Esc closes it', pg.locator('#finder').count() == 0)
    t = pg.evaluate("() => EC.sheets.materials.solveWith('beam', 'beam', {...EC.sheets.materials.P.beam.items[0].ex[0][1]})"); check('materials: beam with its diagrams', '5000' in t.replace(',', '').replace(' ', '') and pg.locator('#v-materials .mfig').count() == 1, t)
    pg.evaluate("() => EC.sheets.materials.solveWith('beam', 'fe', {...EC.sheets.materials.P.beam.items.find(i => i.id === 'fe').ex[0][1]})"); check('materials: finite-element picture', pg.locator('#v-materials .mfig path').count() > 400)
    go(pg, 'mech'); pg.click('#mtabs [data-t=bolt]'); pg.click('[data-mv=types]'); pg.wait_for_timeout(200); check('machine design: drawings of the types', pg.locator('.mgpage .mgc').count() >= 30, str(pg.locator('.mgpage .mgc').count())); pg.click('[data-mv=solve]'); check('machine design: labelled figure beside the solution', pg.locator('#mfigs svg').count() >= 1)
    # machine design: learn, types that move, quiz, cards, exam, one step at a time
    pg.evaluate("() => EC.mech.learn('spring')"); pg.wait_for_timeout(300); g = "document.querySelector('.mlearn .mvg').innerHTML"; f0 = pg.evaluate(g); pg.wait_for_timeout(500); check('learn: the drawing moves', pg.evaluate(g) != f0)
    pg.click('[data-l=play]'); pg.wait_for_timeout(120); f0 = pg.evaluate(g); pg.wait_for_timeout(300); check('learn: pause stops it', pg.evaluate(g) == f0)
    pg.evaluate("() => { const i = document.querySelector('.mlearn input[data-c=n]'); i.value = 3; i.dispatchEvent(new Event('input', {bubbles: true})); }"); pg.wait_for_timeout(200); check('learn: a slider changes numbers and drawing', pg.evaluate(g) != f0 and '34.56' in pg.inner_text('.mlearn .mout2'), pg.inner_text('.mlearn .mout2')[:120]); check('learn: the task is ticked', pg.locator('#v-mech .mtasks li.ok').count() == 1)
    check('learn: fractions stacked', pg.locator('.mwork .frc').count() >= 6 and pg.locator('.midea .frc').count() >= 1)
    for t in ['screw', 'fits', 'rough', 'rivet', 'bolt', 'weld', 'stress', 'coupling', 'std']:
        pg.evaluate("t => EC.mech.learn(t)", t); pg.wait_for_timeout(60)
        for i in range(pg.locator('#v-mech .labs [data-lab]').count()): pg.locator('#v-mech .labs [data-lab]').nth(i).click()
        if not pg.locator('.mlearn .mvg').count(): check('learn: ' + t, False)
    # written questions under the lesson: one step at a time, all at once, answers checked
    pg.evaluate("() => EC.mech.written('weld', 'weld.p1')"); pg.wait_for_timeout(200); wq = pg.locator('.wq[data-id="weld.p1"]'); check('written: no solution before it is asked for', wq.locator('.wst').count() == 0 and wq.locator('.wck input').count() == 1)
    wq.locator('[data-w=n]').click(); a1 = wq.locator('.wst').count(); wq.locator('[data-w=n]').click(); a2 = wq.locator('.wst').count(); wq.locator('[data-w=a]').click(); a3 = wq.locator('.wst').count(); check('written: next step, then the whole solution', (a1, a2) == (1, 2) and a3 > 2 and wq.locator('.wst .frc').count() > 0, f'{a1} {a2} {a3}')
    wq.locator('[data-w=h]').click(); check('written: hidden again', wq.locator('.wst').count() == 0)
    wq.locator('.wck input').fill('3'); wq.locator('.wck button').click(); check('written: wrong answer', 'Not right' in wq.locator('.wres').inner_text()); wq.locator('.wck input').fill('7.2'); wq.locator('.wck button').click(); check('written: right answer', 'BRAVO JOJOO!!' in wq.locator('.wres').inner_text() and 'ok' in wq.get_attribute('class') and pg.inner_text('.mwr .wnote').startswith('1 of'))
    pg.evaluate("() => EC.mech.written('screw', 'screw.t2')"); pg.wait_for_timeout(100); wq = pg.locator('.wq[data-id="screw.t2"]'); wq.locator('[data-w=a]').click(); wq.locator('[data-w=ok]').click(); check('written: theory marked by the student', 'ok' in wq.get_attribute('class') and wq.locator('.wpics svg').count() == 2)
    r = pg.evaluate("async () => { const bad = []; for (const t of Object.keys(EC.mechnotes.NOTES)){ EC.mech.learn(t); document.querySelector('[data-allnotes]').click(); await new Promise(r => setTimeout(r, 60)); const n = document.querySelectorAll('.mnotes>details'), b = document.querySelectorAll('.mnb'); if (n.length !== EC.mechnotes.NOTES[t].length || b.length !== n.length) bad.push(t); if (!document.querySelector('.mfs .fsg') || !document.querySelector(`.mfs a[href='pdf/formulas-${t}.pdf']`)) bad.push(t + ' summary'); document.querySelectorAll('.mneq>div,.mfs .fsr>div').forEach(d => { const c = d.cloneNode(true); c.querySelectorAll('.frc').forEach(e => e.remove()); if (/\\/|\\^/.test(c.textContent.replace(/N\\/mm²?|[A-Z]\\d+\\/[a-z]\\d+/g, ''))) bad.push(t + ': ' + d.textContent); }); } return bad; }")
    check('full lesson: every part opens, fractions stacked, summary with PDF', not r, r)
    pg.evaluate("() => EC.mech.learn('weld')"); pg.click('[data-note="7"] summary'); pg.wait_for_timeout(100); pg.click('[data-note="7"] [data-ex=fcirc]'); check('full lesson: opens its calculator', pg.evaluate("EC.mech.item().id") == 'fcirc')
    pg.evaluate("() => EC.mech.learn('weld')"); check('past exam: marked in its lesson', pg.locator('#v-mech .mlearn .wsrc.fx').count() == 2); pg.click('#v-mech [data-mv=test]'); pg.click('[data-mode=past]'); check('past exam: all questions in order', pg.locator('.mpast .wq').count() == 6 and '40 marks' in pg.inner_text('.mpast'))
    pg.click('.mpast [data-id="bolt.x1"] summary'); pg.click('.mpast [data-id="bolt.x1"] [data-w=a]'); check('past exam: full solution', pg.locator('.mpast [data-id="bolt.x1"] .wst').count() == 9 and pg.locator('.mpast [data-id="bolt.x1"] .wfig svg').count() == 1)
    check('written: every lesson has them', pg.evaluate("() => Object.keys(EC.written.BANK).every(t => { EC.mech.learn(t); return document.querySelectorAll('.mwr .wq').length >= 2; })"))
    pg.evaluate("() => EC.mech.types('spring')"); pg.wait_for_timeout(200); check('types: small drawings move', pg.locator('.mvbox:not([hidden])').count() >= 8)
    pg.evaluate("() => EC.mech.learn('weld')"); pg.click('[data-mt=quiz]'); r = pg.evaluate("EC.mech.quiz().right"); pg.locator('.mtb .exopt').nth(pg.evaluate("EC.mech.quiz().opts.indexOf(EC.mech.quiz().right)")).click(); check('quiz: right answer', 'BRAVO JOJOO!!' in pg.inner_text('.mfb'), r); pg.click('[data-nq]')
    pg.locator('.mtb .exopt').nth(pg.evaluate("EC.mech.quiz().opts.findIndex(x => x !== EC.mech.quiz().right)")).click(); check('quiz: wrong answer shows the right one', 'Not right.' in pg.inner_text('.mfb') and pg.locator('.exopt.yes').count() == 1)
    pg.click('[data-mode=cards]'); pg.click('[data-flip]'); check('cards: answer shown', len(pg.inner_text('.mback')) > 8); pg.click('[data-k="1"]'); check('cards: next one', pg.locator('[data-flip]').count() == 1)
    pg.click('[data-mode=exam]'); pg.click('[data-ex=n] [data-id="5"]'); pg.click('[data-ex=min] [data-id="10"]'); pg.click('[data-ex=go]'); pg.wait_for_timeout(100); check('exam: five questions and a clock', pg.locator('.exdot').count() == 5 and pg.inner_text('.exclock').startswith(('10:', '9:')), pg.inner_text('.exclock'))
    for i in range(5):
        pg.locator('.exdot').nth(i).click()
        if pg.locator('.exin').count(): pg.fill('.exin', '1')
        else: pg.locator('.mtx .exopt').first.click()
    pg.click('.mtx [data-ex=end]'); check('exam: mark and every question', '%' in pg.inner_text('.exmark') and pg.locator('.exr').count() == 5); pg.locator('.exr summary').first.click(); pg.wait_for_timeout(100); check('exam: right answer given', 'Right answer' in pg.inner_text('.exr >> nth=0'))
    pg.click('[data-mode=prog]'); check('progress: every topic', pg.locator('.mprow').count() == 10)
    pg.evaluate("() => EC.mech.open('spring', 'scheck')"); pg.click('[data-one=t]'); n0 = pg.locator('#mres .st:visible').count(); pg.click('[data-one=n]'); pg.click('[data-one=n]'); check('one step at a time', n0 == 0 and pg.locator('#mres .st:visible').count() == 2); pg.click('[data-one=a]'); check('all steps', pg.locator('#mres .st:visible').count() > 3); pg.click('[data-one=t]')
    pg.evaluate("() => { const M = EC.sheets.materials; EC.go('materials'); M.solveWith('beam', 'beam', {...M.P.beam.items.find(i => i.id === 'beam').ex[0][1]}); }"); pg.wait_for_timeout(250); check('large numbers: gaps by style only, and N·m beside N·mm', pg.locator('#v-materials .msum .dg3').count() >= 1 and '5000000' in pg.inner_text('#v-materials .msum') and 'N·m' in pg.inner_text('#v-materials .msum .alt'), pg.inner_text('#v-materials .msum')[:200])
    go(pg, 'practice'); pg.click('[data-pm=exam]'); pg.click('#prex [data-ex=go]'); check('practice: exam over all subjects', pg.locator('#prex .exdot').count() == 10); pg.click('[data-pm=one]'); check('practice: back to single questions', pg.locator('#prq .prc').is_visible())
    # linear algebra: grid of cells, sizes, paste; links from Solve
    go(pg, 'calculus'); pg.evaluate("() => EC.sheets.calculus.solveWith('ode', 'o1', {...EC.sheets.calculus.P.ode.items[0].ex[0][1]})")
    check('calculus: differential equation with a starting value', re.search(r'2·e\^?\(?x\^?2/?2', pg.evaluate("document.querySelector('#cusum').textContent")) and pg.locator('#cudraw svg').count() == 1, pg.inner_text('#cusum'))
    pg.fill('#cuform [data-k=F]', '-2*x*y'); pg.wait_for_timeout(500); check('calculus: typing solves the new equation', re.search(r'e\^?\(?[−-]?x\^?2', pg.evaluate("document.querySelector('#cusum').textContent")), pg.inner_text('#cusum'))
    pg.click('#cutabs [data-t=mul]'); pg.evaluate("() => EC.sheets.calculus.solveWith('mul', 'dbl', {...EC.sheets.calculus.P.mul.items[0].ex[0][1]})"); check('calculus: double integral', '0.0416' in pg.inner_text('#cusum'), pg.inner_text('#cusum'))
    pg.click('#cutabs [data-t=int]'); pg.fill('#cuform [data-k=b]', 'inf'); pg.fill('#cuform [data-k=a]', '1'); pg.fill('#cuform [data-k=F]', '1/x'); pg.wait_for_timeout(400); check('calculus: a divergent integral says so', 'diverges' in pg.inner_text('#cures').lower(), pg.inner_text('#cures')[-200:])
    go(pg, 'linalg'); pg.evaluate("() => { const S = EC.sheets.linalg; S.solveWith('sys', 'det', {...S.P.sys.items.find(i => i.id === 'det').ex[0][1], A: [[1, 2], [3, 4]]}); }")
    check('linalg: determinant', '2' in pg.inner_text('#lasum') and pg.locator('#laform .mxg input').count() == 4, pg.inner_text('#lasum'))
    pg.click('#laform [data-sz="r+"]'); pg.click('#laform [data-sz="c+"]'); check('linalg: grid grows', pg.locator('#laform .mxg input').count() == 9)
    pg.evaluate("""() => { const d = new DataTransfer(); d.setData('text', '2\\t0\\n0\\t1/2'); document.querySelector('#laform .mxg input').dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true})); }"""); pg.wait_for_timeout(250)
    check('linalg: paste from a spreadsheet', pg.locator('#laform .mxg input').count() == 4 and pg.locator('#laform .mxg input').last.input_value() == '1/2' and '1' in pg.inner_text('#lasum'), pg.inner_text('#lasum'))
    go(pg, 'solve'); pg.evaluate("document.querySelector('#v-solve [data-tab=\"mat\"]').click()"); pg.click('[data-op1="det"]'); pg.wait_for_timeout(100); pg.click('#msteps'); pg.wait_for_timeout(200)
    check('solve: matrix steps open in linear algebra', pg.evaluate("EC.sheets.linalg.item().id") == 'det' and pg.locator('#v-linalg').is_visible())
    pg.evaluate("() => EC.sheets.linalg.solveWith('fac', 'svd', {A: [[3, 0], [4, 5]]})"); check('linalg: SVD', '6.708' in pg.inner_text('#lasum'), pg.inner_text('#lasum'))
    pg.click('#latabs [data-t=mat]'); pg.evaluate("() => EC.sheets.linalg.solveWith('mat', 'sym', {how: 'determinant', A: [['k', '1'], ['4', 'k']]})"); check('linalg: letters in the matrix', 'k = 2' in pg.inner_text('#lasum'), pg.inner_text('#lasum'))
    go(pg, 'elec'); pg.select_option('#epre', 'supply'); pg.wait_for_selector('#eout .escope'); check('circuits: time simulation', '14.' in pg.inner_text('#eout .emeas') and pg.locator('#eout .escope .cv').count() == 2, pg.inner_text('#eout')[:200])
    pg.locator('#eout .echs summary').click(); pg.locator('#eout [data-ch]').last.check(); pg.wait_for_timeout(500); check('circuits: choose a curve', pg.locator('#eout .escope .cv').count() == 3, str(pg.locator('#eout .escope .cv').count()))
    pg.locator('#eout .escope').hover(); check('circuits: cursor reads the curves', 'V' in pg.locator('#eout .eleg b').first.inner_text())
    pg.evaluate("() => EC.elec.open(EC.elec.example('ceamp'), 'ac')"); pg.wait_for_timeout(300); check('circuits: small signal', 'Operating point' in pg.evaluate("document.querySelector('#eout').textContent") and 'Gain from the input' in pg.evaluate("document.querySelector('#eout').textContent"))
    pg.evaluate("() => EC.elec.open(EC.elec.example('xfmr'), 'ac')"); pg.wait_for_timeout(300); pg.locator('#ep [data-p] text', has_text='T1').first.click(force=True); pg.wait_for_timeout(200); check('circuits: transformer in the drawing', '12 V' in pg.evaluate("document.querySelector('#eout').textContent"), pg.evaluate("document.querySelector('#eout').textContent")[:300])
    go(pg, 'materials'); pg.evaluate("() => EC.sheets.materials.solveWith('frac', 'kic', {...EC.sheets.materials.P.frac.items[0].ex[0][1]})"); check('materials: critical crack', '15.86' in pg.evaluate("document.querySelector('#v-materials .msum').textContent"), pg.evaluate("document.querySelector('#v-materials .msum').textContent"))
    pg.evaluate("() => EC.sheets.materials.solveWith('corr', 'galv', {...EC.sheets.materials.P.corr.items[1].ex[0][1]})"); check('materials: galvanic cell', 'Zinc' in pg.evaluate("document.querySelector('#v-materials .msum').textContent"))
    go(pg, 'solve'); pg.evaluate("document.querySelector('#v-solve [data-tab=\"sys\"]').click()"); pg.fill('#ssys', '2x + y = 5\nx - y = 1'); pg.click('#sgo'); pg.click('#ssteps'); pg.wait_for_timeout(200)
    check('solve: system steps', '(2, 1)' in pg.inner_text('#lasum'), pg.inner_text('#lasum'))
    # practice: marking, hints, steps, score, every topic and circuit
    pg.evaluate("EC.practice.start('elec', 'circ', 'sp')"); pg.wait_for_timeout(200); a0 = pg.evaluate("EC.practice.q.ans")
    pg.fill('#prans', repr(a0 * 3)); pg.keyboard.press('Enter'); check('practice: wrong answer', 'Not right' in pg.inner_text('#prfb')); pg.fill('#prans', repr(a0)); pg.keyboard.press('Enter'); check('practice: right answer', 'Correct' in pg.inner_text('#prfb'), pg.inner_text('#prfb')); check('practice: first try counts', '0 / 1' in pg.inner_text('#prsc'), pg.inner_text('#prsc'))
    pg.click('#prnew'); pg.click('#prshow'); check('practice: steps', len(pg.inner_text('#prst')) > 100); pg.click('#propen'); pg.wait_for_timeout(200); check('practice: opens the circuit', pg.locator('#v-elec').is_visible())
    bad = pg.evaluate("""() => { const bad = [], P = EC.practice, R = document.querySelector('#v-practice'); EC.go('practice');
      const one = (a, t, i) => { P.start(a, t, i); if (!P.q) return bad.push('none ' + a + '/' + i); const f = P.q.ans, k = P.q.ask, o = R.querySelector('[data-an]'); P.answer(typeof f === 'boolean' ? (f ? 'yes' : 'no') : typeof f === 'number' ? String((k[5] ? Math.abs(f) : f) * (k[3] === 100 ? 100 : 1)) : f); if (!R.querySelector('.pryes')) bad.push('own answer ' + a + '/' + i); document.querySelector('#prshow').click(); if (document.querySelector('#prst').textContent.length < 40 || /NaN|undefined/.test(R.textContent)) bad.push('text ' + a + '/' + i); const w = R.querySelector('.prw'); if (w.scrollWidth > w.clientWidth + 1) bad.push('wide ' + a + '/' + i); };
      Object.keys(EC.practgen.CIRC).forEach(k => one('elec', 'circ', k)); for (const [a, S] of Object.entries(EC.sheets)) for (const [t, T] of Object.entries(S.P)) T.items.forEach(i => { if (i.ask && !i.ask.length || ['classes', 'hb', 'pin'].includes(i.id)) return; one(a, t, i.id); }); return bad; }""")
    check('practice: every problem asks, marks and explains', not bad, str(bad)[:600])
    check('calculators: no JS errors', not errs, '; '.join(errs)[:300])
    ctx.close()


def study(browser, base):
    print('Study system (fresh device)')
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1280, 'height': 800}, _fresh=True)
    pg.on('dialog', lambda d: d.accept())
    check('study: opens on the calculator', pg.evaluate('location.hash') == '#calc' and pg.locator('#onb').count() == 0, pg.evaluate('location.hash'))
    pg.click('#dock [data-app="study"]')
    pg.click('#v-study .mm-n[data-app="tasks"]')
    pg.wait_for_timeout(200)
    check('study: sign-up shows when entering Study life', pg.locator('#onb').count() == 1)
    opts = pg.locator('#onbc [data-k]').count()
    check('study: character editor has many options', opts >= 80, str(opts))
    pg.click('#onbc [data-k=skin] >> nth=6')
    pg.click('#onbc [data-k=hairStyle][data-v=curly]')
    pg.click('#onbgo')
    check('study: name is required', pg.locator('#onb').count() == 1)
    pg.fill('#onbn', 'Sara <b>')
    pg.fill('#onbu', 'Cairo University')
    pg.click('#onbc [data-k=hairStyle][data-v=middle]')
    pg.click('#onbgo')
    pg.wait_for_timeout(300)
    check('study: account created', pg.locator('#onb').count() == 0 and pg.evaluate('EC.auth.current().name') == 'Sara <b>')
    look = pg.evaluate('EC.auth.current().avatar')
    check('study: character saved', look.get('hairStyle') == 'middle', str(look))
    check('study: university saved', pg.evaluate('EC.auth.current().uni') == 'Cairo University')
    check('study: goes on to the chosen screen', pg.evaluate('location.hash') == '#tasks', pg.evaluate('location.hash'))
    go(pg, 'home')
    check('study: name is escaped', pg.locator('.pc-name b').count() == 0 and 'Sara <b>' in pg.text_content('.pc-name'))
    check('study: university on the card', 'Cairo University' in pg.text_content('.pc-uni'))
    check('study: header shows the face', pg.locator('#mebtn svg').count() == 1)
    xp = lambda: pg.evaluate('EC.studyCore.computeXP(EC.study.data(), Date.now()).total')
    # tasks and XP by difficulty
    go(pg, 'tasks')
    for t, d in (('Lab report', 'hard'), ('Read ch. 3', 'easy')):
        pg.fill('#tktitle', t)
        pg.click(f'[data-diff={d}]')
        pg.click('#tadd')
        pg.wait_for_timeout(120)
    check('study: two tasks listed', pg.locator('#tlist .trow').count() == 2)
    x0 = xp()
    pg.click('#tlist .trow:has-text("Lab report") [data-tdone]')
    pg.wait_for_timeout(150)
    check('study: hard task gives 60 XP', xp() - x0 == 60, str(xp() - x0))
    check('study: +XP toast', '+60 XP' in (pg.text_content('#xptoast') or ''))
    # courses, timetable, lectures, exam
    go(pg, 'courses')
    pg.fill('#crcode', 'MATH201')
    pg.fill('#cname', 'Calculus')
    pg.click('#cadd')
    pg.wait_for_timeout(150)
    pg.select_option('#scs', index=1)
    pg.select_option('#sday', str(pg.evaluate('new Date().getDay()')))
    pg.click('#sadd')
    pg.wait_for_timeout(150)
    check('study: class in timetable', pg.locator('.tts').count() == 1)
    pg.click('.cbtn')
    pg.fill('#lfrom', '1')
    pg.fill('#lto', '4')
    pg.click('#lmany')
    pg.wait_for_timeout(150)
    check('study: lectures added', pg.locator('.lrow').count() == 4)
    pg.fill('#lt', 'Integrals')
    pg.fill('#ld', pg.evaluate('EC.studyCore.dstr(Date.now())'))
    pg.fill('#lf', '09:00')
    pg.fill('#lr', 'B204')
    pg.click('#ladd')
    pg.wait_for_timeout(150)
    check('study: lecture with date, time and room', 'Room B204' in pg.text_content('.llist'), pg.text_content('.llist')[-120:])
    pg.click('[data-ledit] >> nth=0')
    pg.fill('.lform [data-lf=room]', 'C101')
    pg.click('.lform [data-lsave]')
    pg.wait_for_timeout(150)
    check('study: lecture edited', 'Room C101' in pg.text_content('.llist'))
    x0 = xp()
    pg.click('[data-lcyc] >> nth=0')
    pg.wait_for_timeout(150)
    check('study: lecture studied +10 XP', xp() - x0 == 10, str(xp() - x0))
    pg.fill('[data-exam$="__mid"] [data-ef=score]', '15')
    pg.press('[data-exam$="__mid"] [data-ef=score]', 'Tab')
    pg.wait_for_timeout(200)
    check('study: level-up shown', pg.locator('.sovl.lvup').count() == 1)
    check('study: grade shown', pg.text_content('.gbox b').strip() not in ('', '–'), pg.text_content('.gbox'))
    # calendar: today's class, the dated lecture and a new event
    go(pg, 'calendar')
    ag = pg.text_content('.agenda')
    check('study: calendar shows class and lecture', 'Lecture' in ag and 'Room B204' in ag, ag[:200])
    pg.fill('#evt', 'Study group')
    pg.fill('#evr', 'Library')
    pg.click('#evadd')
    pg.wait_for_timeout(150)
    check('study: calendar event added', 'Study group' in pg.text_content('.agenda'))
    check('study: month grid', pg.locator('.cal-d').count() == 42)
    # attendance from home
    go(pg, 'home')
    x0 = xp()
    pg.click('[data-att][data-st=present]')
    pg.wait_for_timeout(150)
    check('study: present +20 XP', xp() - x0 == 20, str(xp() - x0))
    pg.click('[data-att][data-st=present]')
    pg.wait_for_timeout(150)
    check('study: tapping again clears attendance', xp() == x0, str(xp() - x0))
    # focus timer survives a reload and logs on end
    go(pg, 'focus')
    pg.click('[data-fmode=pomo25]')
    pg.click('#fstart')
    pg.evaluate("(() => { const s = EC.db.getVal('timer'); s.startedAt -= 6e5; s.phaseStart -= 6e5; EC.db.setVal('timer', s); })()")
    pg.reload()
    pg.wait_for_load_state('networkidle')
    go(pg, 'focus')
    check('study: timer kept after reload', pg.locator('.ring').count() == 1)
    pg.click('#fend')
    pg.wait_for_timeout(300)
    check('study: session logged', pg.evaluate("EC.db.all('studylog').some(g => g.minutes >= 10 && g.focus)"))
    pg.click('.sovl.done [data-close]')
    # swipe to delete with undo
    go(pg, 'tasks')
    pg.click('[data-ttab=all]')
    n0 = pg.locator('#tlist .trow').count()
    pg.click('#tlist .trow >> nth=0 >> [data-del]')
    pg.wait_for_timeout(150)
    check('study: delete removes task', pg.locator('#tlist .trow').count() == n0 - 1)
    pg.click('#toast button')
    pg.wait_for_timeout(150)
    check('study: undo restores task', pg.locator('#tlist .trow').count() == n0)
    # study room: pause sleeps, leave walks away
    go(pg, 'room')
    pg.click('#rmnew')
    pg.wait_for_timeout(200)
    check('study: room seats me studying', pg.locator('.seat.me svg.av-study').count() == 1)
    pg.click('#rmpau')
    pg.wait_for_timeout(200)
    check('study: pause = laptop closed, asleep', pg.locator('.seat.me svg.av-sleep').count() == 1)
    pg.click('#rmres')
    pg.click('#rmleave')
    pg.wait_for_timeout(200)
    check('study: leaving walks away', pg.locator('.seat.leaving svg.av-walk').count() == 1)
    pg.wait_for_timeout(1800)
    check('study: room closed after leaving', pg.locator('#rmnew').count() == 1)
    # projects: chat, files, saved
    go(pg, 'projects')
    pg.fill('#pname', 'Robot arm')
    pg.click('#pnew')
    pg.fill('#chtx', 'hello <img src=x onerror=alert(1)>')
    pg.press('#chtx', 'Enter')
    pg.wait_for_selector('.msg .mt', timeout=3000)
    check('study: chat message shown escaped', pg.locator('.msg .mt').count() == 1 and pg.locator('.msg img').count() == 0, str([pg.locator('.msg .mt').count(), pg.locator('.msg img').count(), pg.evaluate('EC.shared.all("projects").length')]))
    check('study: chat box cleared', pg.input_value('#chtx') == '')
    pg.click('[data-ptab=files]')
    pg.set_input_files('#fup', files=[{'name': 'a.txt', 'mimeType': 'text/plain', 'buffer': b'hi'}])
    pg.wait_for_timeout(500)
    check('study: file uploaded', pg.locator('.flist .trow').count() == 1)
    pg.click('[data-ptab=saved]')
    pg.fill('#svt', 'Datasheet')
    pg.fill('#svu', 'javascript:alert(1)')
    pg.click('#svadd')
    pg.wait_for_timeout(200)
    href = pg.get_attribute('.sitem a', 'href') or ''
    check('study: saved link cannot run script', not href.lower().startswith('javascript'), href)
    check('study: no page errors', not errs, str(errs[:3]))
    check('study: no missing files', not bad, str(bad[:3]))
    c.close()


def phone(browser, base, device):
    print(device['name'])
    c, pg, errs, bad = open_page(browser, base, **device['ctx'])
    w = pg.evaluate('innerWidth')
    for a in APPS:
        go(pg, a)
        check(f'{device["name"]} {a}: no sideways scroll', pg.evaluate('document.documentElement.scrollWidth') <= w + 1)
        check(f'{device["name"]} {a}: page cannot scroll away', pg.evaluate("document.querySelector('main').scrollTop") == 0)
        hidden = pg.evaluate("""() => {
          const dock = document.getElementById('dock').getBoundingClientRect();
          const v = document.querySelector('.view.act').getBoundingClientRect();
          const out = [];
          if (v.bottom > dock.top + 1) out.push('view ends ' + Math.round(v.bottom - dock.top) + 'px under the dock');
          for (const e of document.querySelectorAll('.view.act .split, .view.act .cbar, .view.act .cact .btn')) {
            if (!e.offsetWidth) continue;
            const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
            const row = e.closest('.cact'), rr = row && row.getBoundingClientRect();
            if (rr && (r.left < rr.left - 1 || r.right > rr.right + 1)) continue;  // scrolled out of the sideways row, not hidden
            const hit = document.elementFromPoint(x, y);
            if (!hit || !(e === hit || e.contains(hit))) out.push((e.id || e.className) + ' covered by ' + (hit ? hit.tagName + '#' + hit.id : 'nothing'));
          }
          return out; }""")
        check(f'{device["name"]} {a}: nothing hidden under the dock', not hidden, str(hidden[:3]))
    go(pg, 'sim')
    pg.wait_for_function('EC.sim && EC.sim.ready', timeout=20000)
    check(f'{device["name"]}: sim tabs shown', pg.locator('.stabs').is_visible())
    tap(pg.locator('[data-stab=code]'))
    check(f'{device["name"]}: sim code tab', pg.locator('#arsrc').is_visible() and not pg.locator('#arstage').is_visible())
    tap(pg.locator('[data-stab=bench]'))
    check(f'{device["name"]}: sim circuit tab', pg.locator('#arstage canvas').is_visible())
    check(f'{device["name"]}: sim parts bar shown', pg.locator('#arpal').is_visible())
    dock = pg.evaluate("""() => [...document.querySelectorAll('#dock button')].filter(b => b.offsetWidth)
        .map(b => ({t: b.textContent.trim(), w: b.offsetWidth, over: b.scrollWidth > b.clientWidth + 1}))""")
    check(f'{device["name"]}: dock labels fit', not [d for d in dock if d['over']], str(dock))
    # ten screens share the bar: a 390px phone gets ~38px columns, a 320px one ~31px (the full bar height stays a 44px+ target)
    need = 36 if w >= 375 else 30
    check(f'{device["name"]}: dock targets >= {need}px wide', min(d['w'] for d in dock) >= need, str([d['w'] for d in dock]))
    dh = pg.evaluate("Math.min(...[...document.querySelectorAll('#dock button')].filter(b => b.offsetWidth).map(b => b.offsetHeight))")
    check(f'{device["name"]}: dock targets >= 44px tall', dh >= 44 or w > pg.evaluate('innerHeight'), str(dh))

    # developer tools on a phone: the bit grid and the programmer fit the width
    go(pg, 'dev')
    tap(pg.locator('#v-dev [data-tab=prog]'))
    pg.wait_for_timeout(200)
    check(f'{device["name"]}: dev bit grid fits', pg.evaluate("(() => { const b = document.querySelector('#dpb'); return b.scrollWidth <= b.clientWidth + 1; })()"))
    check(f'{device["name"]}: dev no sideways scroll', pg.evaluate('document.documentElement.scrollWidth') <= w + 1)

    # circuits: swipeable parts bar and the answers arrow
    go(pg, 'elec')
    pg.select_option('#epre', 'bjt')
    pg.wait_for_timeout(400)
    bar = pg.evaluate("(() => { const b = document.querySelector('#v-elec .ctool'); return [b.scrollWidth, b.clientWidth, getComputedStyle(b).overflowX]; })()")
    check(f'{device["name"]}: parts bar scrolls sideways', bar[0] > bar[1] and bar[2] in ('auto', 'scroll'), str(bar))
    sp = pg.locator('#v-elec .split')
    shut0 = pg.evaluate("document.querySelector('#v-elec .ewrap').classList.contains('shut')")
    tap(sp)
    pg.wait_for_timeout(300)
    shut1 = pg.evaluate("document.querySelector('#v-elec .ewrap').classList.contains('shut')")
    check(f'{device["name"]}: arrow opens answers', shut0 and not shut1, f'{shut0}->{shut1}')
    check(f'{device["name"]}: answers visible', pg.locator('#eout').is_visible())
    tap(sp)
    pg.wait_for_timeout(300)
    check(f'{device["name"]}: arrow hides answers', pg.evaluate("document.querySelector('#v-elec .ewrap').classList.contains('shut')"))
    check(f'{device["name"]}: no page errors', not errs, str(errs[:3]))
    check(f'{device["name"]}: no missing files', not bad, str(bad[:3]))
    c.close()


def make_pdf(ops, w=600, h=400):
    """A one-page PDF with the given content stream (Helvetica as F1)."""
    stream = ops.encode('latin-1')
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            ('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>' % (w, h)).encode(),
            b'<< /Length %d >>\nstream\n' % len(stream) + stream + b'\nendstream', b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    out, offs = b'%PDF-1.4\n', []
    for i, o in enumerate(objs):
        offs.append(len(out)); out += b'%d 0 obj\n' % (i + 1) + o + b'\nendobj\n'
    x = len(out)
    out += b'xref\n0 %d\n0000000000 65535 f \n' % (len(objs) + 1) + b''.join(b'%010d 00000 n \n' % o for o in offs)
    out += b'trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(objs) + 1, x)
    return out

def timetable(browser, base):
    """Study life → Courses → Import timetable: paste, exam table, a picture read with the on-device OCR."""
    # import a whole timetable: pasted portal rows, an exam table, and a picture read on the device
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1280, 'height': 800})
    go(pg, 'courses')
    pg.fill('#crcode', 'MATH201')
    pg.fill('#cname', 'Calculus')
    pg.click('#cadd')
    pg.wait_for_timeout(150)
    pg.click('#timp')
    check('import: dialog opens', pg.locator('.tiovl').count() == 1)
    pg.fill('#tipaste', 'Saturday\tFrom 08:00 to 09:30\tK102 O\tENG_201\tLecture\tO\nSunday\tFrom 11:00 to 12:30\tG202 A\tmath201\tTutorial\tB1\nMonday, 9 Nov, 2026\tENG_201\tEnglish For Research Purposes\t15:00 \\\t16:30\nSaturday, 2 Jan, 2027\tMATH201\tCalculus\t08:45 \\\t11:45')
    pg.click('#tiread')
    pg.wait_for_timeout(200)
    check('import: classes and exams listed', pg.locator('.tir').count() == 4, str(pg.locator('.tir').count()))
    check('import: new course with its name', pg.input_value('[data-tiname="ENG_201"]') == 'English For Research Purposes')
    check('import: course matched to the one already added (math201 → MATH201)', pg.locator('[data-tiname="MATH201"]').count() == 0 and pg.locator('[data-tiname="math201"]').count() == 0)
    kinds = pg.eval_on_selector_all('[data-ti^=e] [data-f=kind]', 'els => els.map(e => e.value)')
    check('import: short exam is a midterm, long one a final', kinds == ['mid', 'final'], str(kinds))
    pg.locator('[data-ti^=s] [data-f=room]').first.fill('K102 Hall')
    pg.locator('[data-ti^=s] [data-f=room]').first.dispatch_event('change')
    pg.click('#tiadd')
    pg.wait_for_timeout(300)
    check('import: dialog closes', pg.locator('.tiovl').count() == 0)
    cs = pg.evaluate("EC.db.all('courses').map(c => c.code + ':' + c.name).sort()")
    check('import: courses', cs == ['ENG_201:English For Research Purposes', 'MATH201:Calculus'], str(cs))
    ex = pg.evaluate("EC.db.all('exams').filter(e => e.date).map(e => e.id.split('__')[1] + ' ' + e.date + ' ' + e.time + '-' + e.end).sort()")
    check('import: exam dates set', ex == ['final 2027-01-02 08:45-11:45', 'mid 2026-11-09 15:00-16:30'], str(ex))
    check('import: classes in the timetable', pg.locator('.tts').count() == 2 and 'K102 Hall' in pg.text_content('.tt7'), str(pg.locator('.tts').count()))
    pg.click('#timp')
    pg.fill('#tipaste', 'Saturday From 08:00 to 09:30 K102 O ENG_201 Lecture O')
    pg.click('#tiread')
    pg.wait_for_timeout(200)
    check('import: a class already added is not ticked', pg.locator('.tir.off').count() == 1 and 'already added' in pg.text_content('#tiprev'))
    # a picture of an exam table, drawn here, read by the on-device OCR
    png = pg.evaluate("""(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 150; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 150); g.fillStyle = '#111'; g.font = '22px Arial';
      g.fillText('Exam Day', 10, 30); g.fillText('Course ID', 250, 30); g.fillText('Course Name', 380, 30); g.fillText('Start', 700, 30); g.fillText('End', 800, 30);
      [['Tuesday, 10 Nov, 2026', 'PHY101', 'Physics I', '09:00', '10:30'], ['Thursday, 7 Jan, 2027', 'PHY101', 'Physics I', '12:15', '15:15']].forEach((r, i) => { const y = 75 + i * 40; g.fillText(r[0], 10, y); g.fillText(r[1], 250, y); g.fillText(r[2], 380, y); g.fillText(r[3], 700, y); g.fillText(r[4], 800, y); });
      return c.toDataURL('image/png').split(',')[1]; })()""")
    import base64
    pg.set_input_files('#tiimg', files=[{'name': 'exams.png', 'mimeType': 'image/png', 'buffer': base64.b64decode(png)}])
    try:
        pg.wait_for_function("/Found|Nothing|Could not/.test(document.querySelector('#tistat').textContent)", timeout=120000)
    except Exception:
        pass
    ex = pg.evaluate("EC.studyImport.state ? EC.studyImport.state.exams.map(e => e.code + ' ' + e.kind + ' ' + e.date + ' ' + e.from + '-' + e.to) : []")
    check('import: picture read by OCR', ex == ['PHY101 mid 2026-11-10 09:00-10:30', 'PHY101 final 2027-01-07 12:15-15:15'], pg.text_content('#tistat') + ' ' + str(ex))
    check('import: text read from the picture can be fixed', pg.locator('.tiraw').count() == 1)
    # a PDF from the university site: its own text, and the cell borders for a class over two rows
    pg.click('#ticlear')
    t = lambda x, y, s: '0 0 0 rg BT /F1 11 Tf %d %d Td (%s) Tj ET\n' % (x, y, s)
    ops = '1 1 1 rg 0 0 600 400 re f\n0 0 0 RG 1 w\n'
    for y in (350, 310, 270, 230): ops += '0 %d m 600 %d l S\n' % (y, y)
    for x in (150, 300, 450): ops += '%d 230 m %d 390 l S\n' % (x, x)
    ops += '0.8 0.7 1 rg 150.5 230.5 149 79 re f\n'          # Monday 9:00-11:00, one merged cell
    ops += t(20, 370, 'Time') + t(170, 370, 'Monday') + t(320, 370, 'Tuesday') + t(470, 370, 'Wednesday')
    ops += t(20, 326, '8:00 - 9:00') + t(20, 286, '9:00 - 10:00') + t(20, 246, '10:00 - 11:00')
    ops += t(170, 294, 'CS101') + t(170, 281, 'Lecture') + t(320, 334, 'MA102') + t(320, 320, 'Tutorial') + t(470, 254, 'PH103') + t(470, 240, 'Lab')
    pg.set_input_files('#tifile', files=[{'name': 'timetable.pdf', 'mimeType': 'application/pdf', 'buffer': make_pdf(ops)}])
    try:
        pg.wait_for_function("/Found|Nothing|Could not/.test(document.querySelector('#tistat').textContent)", timeout=60000)
    except Exception:
        pass
    sl = pg.evaluate("EC.studyImport.state ? EC.studyImport.state.slots.map(s => s.day + ' ' + s.code + ' ' + s.from + '-' + s.to + ' ' + s.type) : []")
    check('import: PDF read from its text, merged cell over two rows', sorted(sl) == ['1 CS101 09:00-11:00 Lecture', '2 MA102 08:00-09:00 Tutorial', '3 PH103 10:00-11:00 Lab'], pg.text_content('#tistat') + ' ' + str(sl))
    pg.keyboard.press('Escape')
    check('import: Escape closes', pg.locator('.tiovl').count() == 0)
    check('import: no page errors', not errs, str(errs[:3]))
    check('import: no missing files', not bad, str(bad[:3]))
    c.close()


def database(browser, base):
    """Database screen: draw, convert in every direction, run SQL, algebra, normalization, files, phone."""
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1366, 'height': 860}, accept_downloads=True)
    go(pg, 'db')
    J = pg.evaluate
    put = lambda q, t: (pg.wait_for_selector(q + ' .cm-content'), J('([q, t]) => { const e = document.querySelector(q); e.value = t; e.dispatchEvent(new Event("input")); }', [q, t]))
    val = lambda q: J('q => document.querySelector(q).value', q)
    names = "EC.database.state.erd.nodes.filter(n => n.t !== 'att').map(n => n.name).sort().join()"
    tabs = "EC.database.state.schema.tables.map(t => t.name).sort().join()"
    out = lambda: pg.inner_text('#qout')
    at = lambda name: J("""n => { const g = [...document.querySelectorAll('#ecan .d-n')].find(g => g.textContent.trim() === n); const r = g.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }""", name)
    check('db: COMPANY is there on the first visit', 'EMPLOYEE' in J(names) and pg.locator('#ecan .d-n').count() > 25)
    check('db: ids are unique', J("[...document.querySelectorAll('#v-db [id]')].every(e => document.querySelectorAll('[id=\"' + e.id + '\"]').length === 1)"))

    # draw a small ERD by hand
    pg.click('#dbnew')
    check('db: New clears the page', J("EC.database.state.erd.nodes.length") == 0)
    box = pg.locator('#ecan').bounding_box()
    X, Y = box['x'], box['y']
    def ent(tool, x, y, name, atts):
        pg.click(f'#etool [data-tool="{tool}"]'); pg.mouse.click(X + x, Y + y)
        pg.keyboard.type(name); pg.keyboard.press('Enter'); pg.keyboard.type(atts); pg.keyboard.press('Enter')
    ent('ent', 200, 200, 'STUDENT', '_ID_, Name(First, Last), {Phone}, /Age')
    ent('ent', 650, 200, 'COURSE', '_Code_: varchar(10), Title')
    check('db: entities with attributes', J("EC.database.state.erd.nodes.filter(n => n.t === 'att').length") == 8, str(J("EC.database.state.erd.nodes.length")))
    pg.click('#etool [data-tool="rel"]'); pg.mouse.click(*at('STUDENT')); pg.mouse.click(*at('COURSE'))
    pg.keyboard.type('TAKES'); pg.keyboard.press('Enter'); pg.keyboard.type('Grade'); pg.keyboard.press('Enter')
    check('db: relationship drawn between the two', J(names) == 'COURSE,STUDENT,TAKES' and J("EC.database.state.erd.links.length") == 2)
    pg.locator('#einsp [data-card="N"]').nth(0).click(); pg.locator('#einsp [data-tot]').nth(1).check()
    check('db: M:N and total', J("EC.database.state.erd.links.map(l => l.card + !!l.total).join()") == 'Nfalse,Ntrue')
    x, y = at('STUDENT'); before = J("(() => { const n = EC.database.state.erd.nodes; return [n[0].x, n.find(a => a.of === n[0].id).x]; })()")
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x - 40, y + 30, steps=4); pg.mouse.up()
    after = J("(() => { const n = EC.database.state.erd.nodes; return [n[0].x, n.find(a => a.of === n[0].id).x]; })()")
    check('db: moving an entity takes its attributes', after[0] < before[0] and after[1] - before[1] == after[0] - before[0], f'{before} {after}')
    pg.click('#dbundo'); check('db: undo the move', J("EC.database.state.erd.nodes[0].x") == before[0])
    pg.click('#dbredo'); check('db: redo the move', J("EC.database.state.erd.nodes[0].x") == after[0])

    # ERD -> schema -> SQL -> rows
    pg.click('#dbconv [data-to="schema"]'); pg.wait_for_timeout(200)
    check('db: ERD to schema', J(tabs) == 'COURSE,STUDENT,STUDENT_Phone,TAKES', J(tabs))
    check('db: mapping steps explained', pg.locator('#ssteps li').count() >= 3)
    pg.click('#stool [data-s="row"]'); check('db: textbook form', pg.locator('#sg .d-ar').count() == 3); pg.click('#stool [data-s="box"]')
    pg.click('#dbconv [data-to="sql"]'); pg.wait_for_selector('#qout .st'); pg.click('#qseg [data-v="script"]')
    check('db: schema to SQL', 'CREATE TABLE TAKES' in val('#ssrc') and 'FOREIGN KEY' in val('#ssrc'))
    pg.click('#ssam'); pg.wait_for_function("EC.database.engine && EC.database.engine.S.tables.length === 4 && /4 tables, 2/.test(document.querySelector('#qout').innerText)")
    check('db: sample rows inserted without errors', 'failed' not in out(), out()[:200])
    pg.select_option('#sdia', 'mysql'); check('db: other SQL dialect', 'failed' not in out() and J("EC.database.prefs.d") == 'mysql'); pg.select_option('#sdia', 'mssql')

    # change the SQL: the ERD says it is old, then follows on request
    J("EC.database.setScript(EC.database.state.script + '\\nCREATE TABLE ROOM (Room_no INT PRIMARY KEY, Code VARCHAR(10) REFERENCES COURSE(Code));')")
    pg.click('#dbt [data-t="erd"]'); check('db: an edited ERD is not replaced silently', pg.is_visible('#dbstale') and 'ROOM' not in J(names))
    pg.click('#dbstale [data-up]'); check('db: SQL to ERD on request', 'ROOM' in J(names) and not pg.is_visible('#dbstale'), J(names))
    check('db: composite and multivalued attributes survive', J("EC.database.state.erd.nodes.some(n => n.multi) && EC.database.state.erd.nodes.some(n => n.name === 'First' )"))

    # text form, checks
    pg.mouse.click(X + 5, Y + 5); pg.click('#etx summary'); pg.fill('#etxt', 'entity A: _x_\nentity B: y\nrel R: A 1, B N total'); pg.click('#etgo')
    check('db: ERD from text', J(names) == 'A,B,R'); check('db: a missing key is reported', pg.locator('#einsp .dbchk').count() >= 1)
    pg.fill('#etxt', 'entity A: _x_\nnonsense here'); pg.click('#etgo'); check('db: text error has its line', 'Line 2' in pg.inner_text('#eterr'), pg.inner_text('#eterr'))

    # schema editor
    pg.select_option('#dbex', 'company'); pg.click('#dbt [data-t="schema"]'); pg.wait_for_timeout(100)
    pg.click('#sinsp [data-tab="PROJECT"]'); pg.fill('#sinsp [data-tn]', 'PROJ'); pg.keyboard.press('Tab')
    check('db: renaming a table updates the foreign keys', J("EC.database.state.schema.tables.find(t => t.name === 'WORKS_ON').fks.map(f => f.ref).sort().join()") == 'EMPLOYEE,PROJ')
    pg.locator('#sinsp .dbcol [data-c="name"]').first.fill('Title'); pg.keyboard.press('Tab')
    pg.click('#dbconv [data-to="sql"]'); pg.wait_for_function("/6 tables, 45 rows/.test(document.querySelector('#qout').innerText)")
    check('db: rows survive renamed table and column', 'failed' not in out(), out()[:200])
    pg.click('#dbundo'); pg.click('#dbundo'); pg.click('#dbundo'); check('db: undo back to PROJECT', 'PROJECT' in J(tabs), J(tabs))

    # queries
    pg.select_option('#dbex', 'company'); pg.click('#dbt [data-t="sql"]'); pg.click('#qseg [data-v="query"]')
    run = lambda q: (put('#qsrc', q), J("document.querySelector('#qout').innerHTML = ''"), pg.click('#qrun'), pg.wait_for_function("document.querySelector('#qout').innerText.length > 3"))
    run("SELECT Lname FROM EMPLOYEE WHERE Dno = 5 ORDER BY Lname"); check('db: query result', pg.locator('#qout tbody tr').count() == 4 and 'English' in out())
    run('SELECT Lnam FROM EMPLOYEE'); check('db: helpful error', 'Did you mean Lname' in out(), out())
    run("DELETE FROM DEPENDENT WHERE Sex = 'F'"); check('db: changes are counted', '1 change' in pg.inner_text('#qtabs'))
    pg.reload(); pg.wait_for_selector('#qtabs [data-log]'); run('SELECT COUNT(*) FROM DEPENDENT'); check('db: changes stay after a reload', '3' == pg.inner_text('#qout tbody td'), out())
    pg.click('#qtabs [data-log="reset"]'); pg.wait_for_timeout(200); run('SELECT COUNT(*) FROM DEPENDENT'); check('db: reset brings the rows back', '7' == pg.inner_text('#qout tbody td'))
    run("SELECT '<img src=x onerror=window.hacked=1>' AS a"); check('db: values are shown as text', not J("window.hacked") and pg.locator('#qout img').count() == 0)
    with pg.expect_download() as d: pg.click('#qout [data-csv]')
    check('db: CSV download', d.value.suggested_filename == 'result.csv')
    pg.click('#qprac'); put('#qsrc', 'SELECT Fname, Lname FROM EMPLOYEE'); pg.click('#dbprc [data-p="check"]'); pg.wait_for_function("document.querySelector('#pmsg').innerText"); check('db: wrong answer explained', '3 columns' in pg.inner_text('#pmsg'), pg.inner_text('#pmsg'))
    put('#qsrc', 'SELECT Salary, Fname, Lname FROM EMPLOYEE WHERE Dno IN (4)'); pg.click('#dbprc [data-p="check"]'); pg.wait_for_function("/Correct/.test(document.querySelector('#pmsg').innerText)"); check('db: right answer accepted in any form', True)

    # algebra
    put('#qsrc', "SELECT Lname FROM EMPLOYEE, DEPARTMENT WHERE Dno = Dnumber AND Dname = 'Research'"); pg.click('#qalg'); pg.wait_for_selector('#aout svg')
    check('db: SQL to algebra', '⋈' in val('#asrc') and pg.locator('#aout tbody tr').count() == 4, val('#asrc'))
    put('#asrc', ''); pg.click('#akeys [data-k="π"]'); pg.keyboard.type('Dname (DEPARTMENT)'); pg.click('#arun'); pg.wait_for_function("document.querySelectorAll('#aout tbody tr').length === 3")
    check('db: algebra keys, result and SQL', 'SELECT' in pg.inner_text('#aout .dbsql'))
    with pg.expect_download() as d: pg.click('#atree')
    check('db: query tree picture', d.value.suggested_filename.endswith('.png'))

    # normalization
    pg.click('#dbt [data-t="norm"]'); pg.click('#nseg [data-v="data"]'); pg.select_option('#nxd', '0')
    check('db: 1NF rows', pg.locator('#nout tbody tr').count() == 9); pg.click('#nuse'); check('db: partial dependency found', '1NF' in pg.inner_text('#nout .msum'), pg.inner_text('#nout')[:200])
    pg.locator('#nout [data-send]').nth(1).click(); pg.wait_for_timeout(200); check('db: 3NF tables sent to Schema', J("EC.database.state.schema.tables.length") >= 2 and J("EC.database.prefs.tab") == 'schema')
    pg.click('#dbt [data-t="sql"]'); pg.wait_for_function("/tables?, \\d+ rows/.test(document.querySelector('#qout').innerText)"); check('db: with their rows', 'failed' not in out() and ', 0 rows' not in out(), out()[:300])

    # designs and pictures
    pg.click('#dbfiles'); pg.fill('#dbnm', 'My design'); pg.click('#dbfbox [data-f="save"]'); pg.select_option('#dbex', 'gym'); pg.click('#dbfbox [data-open="My design"]')
    check('db: saved design opens again', J("EC.database.state.name") == 'My design')
    pg.select_option('#dbex', 'gym'); pg.click('#dbt [data-t="erd"]')
    for kind in ('png', 'svg'):
        with pg.expect_download() as d: pg.click(f'#etool [data-e="{kind}"]')
        check(f'db: ERD {kind}', os.path.getsize(d.value.path()) > 3000)
    J("document.querySelector('#ecan').focus()"); n = J("EC.database.state.erd.nodes.length"); pg.mouse.click(*at('TRAINER')); pg.keyboard.press('Delete')
    check('db: Delete removes an entity with its attributes', J("EC.database.state.erd.nodes.length") <= n - 5); pg.keyboard.press('Control+z'); check('db: Ctrl+Z', J("EC.database.state.erd.nodes.length") == n)

    # pull lines from the edges
    pg.select_option('#dbex', 'company'); pg.click('#dbt [data-t="erd"]'); pg.click('#etool [data-e="clr"]')
    check('db: Clear all empties the page', J("EC.database.state.erd.nodes.length") == 0); pg.locator('.toast button, #toast button').first.click()
    check('db: Clear all can be undone', J("EC.database.state.erd.nodes.length") > 25); pg.click('#etool [data-e="clr"]')
    ent('ent', 200, 200, 'A', '_ID_, Name'); ent('ent', 700, 200, 'B', '_Code_'); pg.mouse.click(X + 450, Y + 500)
    def side(name, dx, dy):
        b = J("""n => { const g = [...document.querySelectorAll('#ecan .d-n')].find(g => g.textContent.trim() === n).querySelector('rect,polygon,path,ellipse').getBoundingClientRect(); return [g.x, g.y, g.width, g.height]; }""", name)
        return b[0] + b[2] / 2 + dx * (b[2] / 2 - 2), b[1] + b[3] / 2 + dy * (b[3] / 2 - 2)
    def pull(a, b, shot=False):
        pg.mouse.move(*a); check('db: the edge shows it can be pulled', J("document.querySelector('#ecan').classList.contains('wire')")); pg.mouse.down(); pg.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 30, steps=4); pg.mouse.move(*b, steps=4); check('db: a line follows the pointer', pg.locator('#ewire .d-pull').count() == 1); pg.mouse.up()
    where = J("EC.database.state.erd.nodes[0].x"); pull(side('A', .4, 1), at('B')); pg.keyboard.press('Escape')
    check('db: edge to entity makes a relationship', J("EC.database.state.erd.links.length") == 2 and J(names) == 'A,B,RELATES' and J("EC.database.state.erd.nodes[0].x") == where, J(names))
    pull(side('A', .5, 1), (X + 200, Y + 480)); check('db: a line to empty paper asks', pg.is_visible('#epop')); pg.click('#epop [data-new="ent"]'); pg.keyboard.type('C'); pg.keyboard.press('Enter'); pg.keyboard.press('Escape')
    check('db: related entity made', J("EC.database.state.erd.nodes.filter(n => n.t !== 'att').length") == 5 and J("EC.database.state.erd.links.length") == 4, J(names))
    pull(side('C', 1, .3), at('RELATES')); check('db: edge to a relationship makes it ternary', J("(() => { const D = EC.database.state.erd, r = D.nodes.find(n => n.name === 'RELATES'); return D.links.filter(l => l.rel === r.id).length; })()") == 3)
    pull(side('Name', 0, 1), at('B')); check('db: an attribute moves to another entity', J("(() => { const n = EC.database.state.erd.nodes; return n.find(a => a.name === 'Name').of === n.find(b => b.name === 'B').id; })()"))
    n = J("EC.database.state.erd.links.length"); pull(side('A', -1, .2), (X + 60, Y + 420)); pg.keyboard.press('Escape'); check('db: Escape drops the line', J("EC.database.state.erd.links.length") == n and not pg.is_visible('#epop'))
    pg.click('#dbt [data-t="schema"]'); pg.click('#stool [data-s="clr"]'); check('db: Clear all in Schema', J("EC.database.state.schema.tables.length") == 0)
    J("EC.database.setScript('CREATE TABLE P (ID INT PRIMARY KEY, X INT); CREATE TABLE Q (No INT PRIMARY KEY, Pid VARCHAR(9));')"); pg.click('#dbt [data-t="sql"]'); pg.click('#dbconv [data-to="schema"]'); pg.wait_for_timeout(300)
    tb = lambda n, c: J("""([n, c]) => { const t = EC.database.state.schema.tables.find(t => t.name === n), p = new DOMPoint(t.x + 4, t.y + 35 + c * 22 + 11).matrixTransform(document.querySelector('#sg').getScreenCTM()); return [p.x, p.y]; }""", [n, c])
    a, b = tb('Q', 1), tb('P', 0); pg.mouse.move(*a); pg.mouse.down(); pg.mouse.move(a[0] - 30, a[1] + 40, steps=3); pg.mouse.move(b[0] + 30, b[1], steps=4); pg.mouse.up()
    check('db: column pulled to a key is a foreign key', J("JSON.stringify(EC.database.state.schema.tables.find(t => t.name === 'Q').fks.map(f => [f.cols, f.ref, f.rcols]))") == '[[["Pid"],"P",["ID"]]]' and J("EC.database.state.schema.tables.find(t => t.name === 'Q').cols[1].type") == 'INT', J("JSON.stringify(EC.database.state.schema.tables.map(t => t.fks))"))

    # the editor writes with you
    pg.select_option('#dbex', 'company'); pg.click('#dbt [data-t="sql"]'); pg.click('#qseg [data-v="query"]'); pg.wait_for_selector('#qout .st'); put('#qsrc', '')
    q = pg.locator('#qsrc').bounding_box(); check('db: SQL is in the main area', q['width'] > 850 and q['height'] > 200, str(q))
    def typed(t, *keys):
        put('#qsrc', ''); pg.click('#qsrc .cm-content'); pg.keyboard.type(t, delay=6)
        for k in keys: pg.wait_for_timeout(260); pg.keyboard.press(k)
        return val('#qsrc')
    check('db: < writes <>', typed('a <') == 'a <>'); check('db: the next key drops it', typed('a <5') == 'a <5' and typed('a <= 5') == 'a <= 5' and typed('a < 5') == 'a < 5'); check('db: > keeps it', typed('a <> 5') == 'a <> 5' and typed('a <', 'Tab') == 'a <>'); check('db: Backspace removes both', typed('a <', 'Backspace') == 'a ')
    check('db: ( and quotes are closed', typed("f('x") == "f('x')" and typed("f('x')") == "f('x')"); check('db: < in a text stays alone', typed("'a<") == "'a<'")
    pg.click('#qsrc .cm-content'); put('#qsrc', ''); pg.keyboard.type('ab'); check('db: typed letters light up', pg.locator('#qsrc .cm-light .lit').count() >= 1); pg.keyboard.press('Backspace'); pg.wait_for_selector('#qsrc .cm-light .gone'); check('db: deleted letters burn', True); pg.wait_for_timeout(1000); check('db: the light goes out', pg.locator('#qsrc .cm-light span').count() == 0)
    typed('SELECT * FROM EMPLOYEE E JOIN '); pg.wait_for_selector('.cm-tooltip-autocomplete li'); pg.wait_for_timeout(120); pg.keyboard.press('Tab')
    check('db: JOIN completed from the foreign key', val('#qsrc').endswith('JOIN DEPARTMENT ON E.Dno = DEPARTMENT.Dnumber'), val('#qsrc'))
    typed('SELECT Lnam FROM EMPLOYEE'); pg.wait_for_selector('#qsrc .cm-lintRange-error'); check('db: mistake underlined while typing', pg.inner_text('#qsrc .cm-lintRange-error') == 'Lnam' and '1 error' in pg.inner_text('#qstat'))
    pg.hover('#qsrc .cm-lintRange-error'); pg.click('.cm-diagnosticAction'); check('db: quick fix', val('#qsrc') == 'SELECT Lname FROM EMPLOYEE', val('#qsrc'))
    pg.click('#qbar [data-q="fmt"]'); check('db: Format', val('#qsrc') == 'SELECT Lname\nFROM EMPLOYEE'); pg.click('#qsrc .cm-content'); pg.keyboard.press('F5'); pg.wait_for_function("document.querySelectorAll('#qout tbody tr').length === 8")
    pg.click('#qbar [data-q="clr"]'); check('db: Clear all in SQL', val('#qsrc') == ''); pg.locator('.toast button, #toast button').first.click(); check('db: and its undo', val('#qsrc').startswith('SELECT Lname'))
    pg.click('#qseg [data-v="script"]'); pg.wait_for_timeout(1500); check('db: the example script has no false errors', pg.inner_text('#qstat [data-er]') == 'No errors', pg.inner_text('#qstat')); pg.click('#qseg [data-v="query"]')
    check('db: no page errors', not errs and not bad, str(errs[:3] + bad[:3])); c.close()

    # finger: tap tools, convert, run
    c, pg, errs, bad = open_page(browser, base, **{k: v for k, v in PHONE.items()})
    go(pg, 'db'); pg.locator('#dbnew').tap(); box = pg.locator('#ecan').bounding_box()
    pg.locator('#etool [data-tool="ent"]').tap(); pg.touchscreen.tap(box['x'] + 150, box['y'] + 90)
    check('db phone: tap places an entity', pg.evaluate("EC.database.state.erd.nodes.length") == 1)
    pg.fill('#einsp [data-add]', '_ID_, Name'); tap(pg.locator('#einsp [data-addb]')); check('db phone: attributes added', pg.evaluate("EC.database.state.erd.nodes.length") == 3)
    tap(pg.locator('#dbconv [data-to="sql"]')); pg.wait_for_selector('#qout .st'); check('db phone: straight to SQL', 'CREATE TABLE' in pg.evaluate("EC.database.state.script"))
    for t in ('erd', 'schema', 'sql', 'alg', 'norm'):
        pg.evaluate(f"EC.database.tab('{t}')"); pg.wait_for_timeout(250); check(f'db phone {t}: no sideways scroll', pg.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#v-db .mwrap')].every(e => e.scrollWidth <= e.clientWidth + 1)"))
    check('db phone: no page errors', not errs and not bad, str(errs[:3] + bad[:3])); c.close()


def paper(browser, base):
    """Handwriting symbols, reading from a photo, and the backup file."""
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1280, 'height': 860}, accept_downloads=True)
    font = open(os.path.join(ROOT, 'tests', 'synthfont.js')).read().replace('module.exports=', 'window.SF=')
    pg.evaluate("s => { (0, eval)('(function(){' + s + '})()'); }", font)
    pg.route('https://inputtools.google.com/**', lambda r: r.abort())
    go(pg, 'notes')
    for name, tex, want in (('integral', "[{i:['0','1']},'x^2dx']", '1/3'), ('fraction equation', "[{n:['x+1'],d:['2']},'=3']", 'x = 5'), ('root', "[{r:['x+1']},'=3']", 'x = 8'), ('sum', "[{s:['n=1','10']},'n^2']", '385')):
        pg.evaluate(f"EC.notes._strokes(SF.tex({tex}, 80, 140, 44, .02, 7).strokes, true)"); pg.wait_for_selector('#nsug .nsr')
        check(f'notes: {name} read and solved', re.sub(r'\s', '', want).replace('/', '') in re.sub(r'[\s/]', '', pg.inner_text('#nsug .nsr')), pg.inner_text('#nsug .nsc')[:200])
    # a photo of two lines, one on uneven paper
    n0 = pg.evaluate("EC.store.get('notes', {pages: []}).pages.length")
    pg.evaluate("""async () => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1500; c.height = 1000; const g = x.createLinearGradient(0, 0, 1500, 1000); g.addColorStop(0, '#f1ede2'); g.addColorStop(1, '#a9a498'); x.fillStyle = g; x.fillRect(0, 0, 1500, 1000);
      x.strokeStyle = '#1d2a55'; x.lineWidth = 7; x.lineCap = x.lineJoin = 'round'; for (const s of SF.write('2x+3=7', 70, 60, 44, .02, 5).strokes.concat(SF.tex([{n: ['1'], d: ['2']}, '+3'], 70, 210, 44, .02, 9).strokes)){ x.beginPath(); s.p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](q[0] * 2.4, q[1] * 2.4)); x.stroke(); }
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .8)), d = new DataTransfer(); d.items.add(new File([b], 'page.jpg', {type: 'image/jpeg'})); const f = document.getElementById('nphotof'); f.files = d.files; f.dispatchEvent(new Event('change')); }""")
    pg.wait_for_function("document.querySelectorAll('#nsug .nsc').length === 2", timeout=15000)
    t = pg.inner_text('#nsug'); check('photo: both lines read and solved', 'x = 2' in t and '3.5' in t, t[:300])
    pg.wait_for_timeout(400); check('photo: goes on a new page, the old one is kept', pg.evaluate("EC.store.get('notes').pages.length") == max(1, n0) + 1)
    if os.environ.get('SHOT'): pg.screenshot(path=os.environ['SHOT'] + '/photo.png')
    pg.click('#nundo'); pg.wait_for_timeout(400); check('photo: undo takes all of it back', pg.evaluate("(() => { const d = EC.store.get('notes'); return d.pages[d.cur].s.length; })()") == 0)
    pg.click('#nredo'); pg.wait_for_timeout(400)
    pg.evaluate("""async () => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#eee'; x.fillRect(0, 0, 600, 400); const b = await new Promise(r => c.toBlob(r)), d = new DataTransfer(); d.items.add(new File([b], 'e.png', {type: 'image/png'})); const f = document.getElementById('nphotof'); f.files = d.files; f.dispatchEvent(new Event('change')); }""")
    pg.wait_for_function("/No writing/.test((document.getElementById('toast') || {}).innerText)", timeout=8000); check('photo: a blank page says so', True)

    # backup: save, clear the browser, restore in a new one
    pg.evaluate("async () => { EC.store.set('gfns', ['x^2']); EC.db.put('tasks', {id: 'k1', title: 'Report'}); await EC.files.put('file1', new Blob(['hello'], {type: 'text/plain'})); localStorage.setItem('ec.srv', JSON.stringify({code: 'secret-code', uid: 'zz'})); }")
    go(pg, 'me')
    with pg.expect_download() as dl: pg.click('[data-bk="save"]')
    path = dl.value.path(); raw = open(path).read(); check('backup: file named by date', dl.value.suggested_filename.startswith('jscalc-backup-20'))
    check('backup: the server code is not in the file', 'secret-code' not in raw)
    c.close()
    c, pg, errs2, bad2 = open_page(browser, base, _fresh=True, viewport={'width': 1280, 'height': 860})
    pg.evaluate("localStorage.setItem('ec.zz', JSON.stringify('mine'))"); pg.click('#mebtn'); pg.wait_for_selector('#onb')
    pg.on('dialog', lambda d: d.accept())
    def restore(data):
        with pg.expect_file_chooser() as fc: pg.click('#onb [data-bk="load"]')
        fc.value.set_files({'name': 'b.json', 'mimeType': 'application/json', 'buffer': data})
    for junk in (b'not json', b'{"app":"other"}', b'{"app":"JScalc backup","v":1,"data":{"ec.notes":"{broken"}}'):
        restore(junk); pg.wait_for_function("/not a JScalc|damaged/.test((document.getElementById('toast') || {}).innerText)"); pg.evaluate("(document.getElementById('toast') || {}).innerText = ''")
    check('backup: a wrong or damaged file changes nothing', pg.evaluate("localStorage.getItem('ec.zz')") == '"mine"')
    with pg.expect_navigation(): restore(raw.encode())
    pg.wait_for_load_state('networkidle')
    r = pg.evaluate("(async () => ({who: EC.auth.current() && EC.auth.current().name, task: (EC.db.get('tasks', 'k1') || {}).title, pages: EC.store.get('notes').pages.length, g: EC.store.get('gfns'), f: await (await EC.files.get('file1')).text(), lab: localStorage.getItem('ec.zz')}))()")
    check('backup: everything is back in a clean browser', r['who'] == 'Tester' and r['task'] == 'Report' and r['pages'] == max(1, n0) + 1 and r['f'] == 'hello' and r['lab'] is None, str(r))
    check('paper: no page errors', not [e for e in errs + errs2 if 'ERR_FAILED' not in e] and not bad + bad2, str((errs + errs2)[:3] + (bad + bad2)[:3])); c.close()
    # phone: the photo button is reachable and the page does not scroll sideways
    c, pg, errs, bad = open_page(browser, base, **{k: v for k, v in PHONE.items()}); go(pg, 'notes')
    check('notes phone: photo button can be tapped', pg.evaluate("(() => { const b = document.getElementById('nphoto'); b.scrollIntoView({inline: 'center', block: 'nearest'}); const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return b.contains(e) && r.width >= 32 && document.documentElement.scrollWidth <= innerWidth; })()"))
    go(pg, 'me'); check('backup phone: fits', pg.evaluate("document.querySelector('#bkc').scrollWidth <= document.querySelector('#bkc').clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth")); c.close()


def coding(browser, base):
    """The Coding screen: programs run, stay in their box, and the compiler service is used as agreed (answered here by a stand-in)"""
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1280, 'height': 820}); sent = []
    pg.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())
    ok = '{"code":0,"didExecute":true,"timedOut":false,"truncated":false,"stdout":[{"text":"<img src=x onerror=window.PWN=1>"},{"text":"done"}],"stderr":[],"buildResult":{"code":0,"stdout":[],"stderr":[]}}'
    no = '{"code":-1,"didExecute":false,"stdout":[],"stderr":[{"text":"Build failed"}],"buildResult":{"code":1,"stdout":[],"stderr":[{"text":"<source>:2:10: error: \'y\' was not declared in this scope"}]}}'
    def god(r): sent.append(r.request); r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=no if 'broken' in (r.request.post_data or '') else ok)
    pg.route('https://godbolt.org/**', god)
    go(pg, 'code'); out = lambda: pg.evaluate("document.querySelector('#cdo').textContent")
    idle = "!document.querySelector('#cdrun').disabled || !document.querySelector('#cdask').hidden"
    def run(lang, files, *answers):
        pg.evaluate("([l, f]) => EC.coding.open(l, 't', f)", [lang, files]); pg.click('#cdrun')
        for a in answers: pg.wait_for_function("!document.querySelector('#cdask').hidden"); pg.fill('#cdans', a); pg.keyboard.press('Enter')
        pg.wait_for_function(idle); pg.wait_for_timeout(150); return out()
    check('coding: seven languages, and SQL, MATLAB and Arduino next to them', pg.locator('#cdt [data-l]').count() == 7 and pg.locator('#cdt [data-go]').count() == 3)
    r = run('js', {'main.js': 'const a = prompt("A?");\nconst b = prompt("B?");\nconsole.log(require("./add.js")(+a, +b));', 'add.js': 'module.exports = (a, b) => a + b;'}, '4', '5')
    check('coding: input, two files, nothing printed twice', r.startswith('A? 4\nB? 5\n9\nFinished'), r)
    r = run('js', {'main.js': 'function f(x) {\n  return x.y.z;\n}\nf({});'}); check('coding: an error names its line', 'TypeError' in r and 'main.js:2' in r, r)
    pg.click('.cdgo >> nth=0'); check('coding: a tap on it goes to the line', pg.evaluate("document.querySelector('#cdhosts .dbed:not([hidden])').line") == 2); check('coding: the line is marked in the editor', '1 error' in pg.inner_text('#cdstat'), pg.inner_text('#cdstat'))
    r = run('js', {'main.js': 'const a = 1;\nconst b = ;\n'}); check('coding: a syntax error is placed too', 'SyntaxError' in r and 'main.js:2' in r, r)
    # the box
    r = run('js', {'main.js': 'const T = {storage: () => localStorage.length, cookie: () => document.cookie, page: () => parent.EC, top: () => top.EC, db: () => indexedDB.open("x"), talk: () => postMessage("x")};\nfor (const k in T) try { T[k](); console.log("OPEN", k); } catch (e) { console.log("shut", k); }\nfor (const u of ["https://example.com/", "https://godbolt.org/api/languages", "' + base + 'index.html"]) try { await fetch(u); console.log("OPEN", u); } catch (e) { console.log("shut net"); }'})
    check('coding: no storage, cookies, page, database or network inside', 'OPEN' not in r and r.count('shut') == 9, r); check('coding: the program sent nothing out', not sent)
    r = run('js', {'main.js': 'console.log("<img src=x onerror=window.PWN=1>"); console.error("<b>x</b> main.js:1");'}); check('coding: output is text, never markup', '<img src=x' in r and '<b>x</b>' in r and not pg.evaluate("window.PWN || document.querySelectorAll('#cdo img').length"), r)
    r = run('js', {'main.js': 'while (true) console.log("again and again");'}); check('coding: a flood of output is stopped', 'printed too much' in r and len(r) < 260000, r[-200:])
    pg.evaluate("EC.coding.open('js', 'loop', {'main.js': 'console.log(1); while (true) {}'})"); pg.click('#cdrun'); pg.wait_for_function("/1/.test(document.querySelector('#cdo').textContent)"); check('coding: the page lives while a loop runs', pg.evaluate('1 + 1') == 2); pg.click('#cdstop'); pg.wait_for_function(idle); check('coding: Stop ends an endless loop', 'Stopped.' in out(), out())
    # web page
    pg.evaluate("EC.coding.open('web', 'w', {'index.html': '<!doctype html><body><p id=p>x</p><script src=\"script.js\"></script>', 'style.css': '', 'script.js': 'document.getElementById(\"p\").textContent = \"ran\";\\nfor (const f of [() => localStorage.x, () => parent.EC, () => document.cookie, () => { top.location = \"https://example.com\"; }]) try { f(); console.log(\"OPEN\"); } catch (e) { console.log(\"shut\"); }\\nfoo.bar();'})"); pg.click('#cdrun')
    pg.wait_for_function("/foo is not defined/.test(document.querySelector('#cdo').textContent)"); r = out(); check('coding: a page is shown', pg.frame_locator('#cdpage iframe').locator('#p').inner_text() == 'ran'); check('coding: a page is shut in as well', r.count('shut') == 4 and 'OPEN' not in r, r); check('coding: an error in a page names file and line', 'script.js:3' in r, r)
    check('coding: frames are sandboxed without an origin', pg.evaluate("[...document.querySelectorAll('iframe')].filter(f => f.srcdoc).every(f => f.getAttribute('sandbox') === 'allow-scripts')"))
    # examples are looked at without piling up; the old output says so; Format
    n = pg.evaluate("EC.coding.state.P.length"); pg.click('#cdt [data-l="js"]')
    for i in range(3): pg.select_option('#cdex', str(i)); pg.wait_for_timeout(60)
    check('coding: examples do not pile up', pg.evaluate("EC.coding.state.P.length") == n); TYPE = "t => { const e = document.querySelector('#cdhosts .dbed:not([hidden])'); e.value = t; e.dispatchEvent(new Event('input')); }"
    pg.evaluate(TYPE, 'console.log( 1+1 );for(;;){break;}'); check('coding: a changed example is kept', pg.evaluate("EC.coding.state.P.length") == n + 1)
    pg.click('#cdstat [data-ed=format]'); check('coding: Format writes one statement a line', pg.evaluate("EC.coding.project.files['main.js']") == 'console.log(1 + 1);\nfor (;;) {\n  break;\n}', pg.evaluate("EC.coding.project.files['main.js']")); pg.click('#cdstat [data-ed=format]'); check('coding: Format says when nothing changes', 'Already tidy' in pg.inner_text('#toast'))
    pg.click('#cdrun'); pg.wait_for_function(idle); pg.wait_for_timeout(150); a = pg.is_hidden('#cdold'); pg.evaluate(TYPE, 'console.log(3);'); check('coding: output of the last run is marked after a change', a and pg.is_visible('#cdold'))
    pg.evaluate("EC.coding.open('js', 'loop2', {'main.js': 'while (true) {}'})"); pg.click('#cdrun'); pg.wait_for_function("document.querySelector('#cdstat [data-run]').textContent === 'Running…'"); check('coding: the bar under the editor says it is running', True); pg.click('#cdstop'); pg.wait_for_function(idle)
    # compiler service: asks once, warns about keys, limits, shows places
    pg.evaluate("EC.coding.state.cc = 'cloud'")
    CPP = {'main.cpp': '#include <iostream>\nint main() { std::cout << 1; }\n'}
    pg.evaluate("f => EC.coding.open('cpp', 'c', f)", CPP); pg.click('#cdrun'); pg.wait_for_selector('.cdsure'); check('coding: asks before a program leaves the device', not sent and 'godbolt.org' in pg.inner_text('.cdsure')); pg.click('.cdsure [data-n]'); pg.wait_for_timeout(150); check('coding: Cancel sends nothing', not sent); check('coding: the consent does not empty the output, and says what it waits for', 'Press Run' in out() and 'Waiting for your agreement' in out() and 'Not run' in out(), out())
    pg.click('#cdrun'); pg.click('.cdsure [data-y]'); pg.wait_for_function("/done/.test(document.querySelector('#cdo').textContent)"); h = sent[0].headers; check('coding: sent once, without cookies or an account', len(sent) == 1 and not any(k in h for k in ('cookie', 'authorization', 'referer', 'apikey')), str(h)); check('coding: the answer is text too', not pg.evaluate("window.PWN || document.querySelectorAll('#cdo img').length"))
    pg.click('#cdrun'); pg.wait_for_timeout(150); check('coding: a pause between runs', 'Waiting' in pg.inner_text('#cdst') and len(sent) == 1, pg.inner_text('#cdst')); pg.click('#cdstop'); pg.wait_for_function(idle); pg.evaluate("EC.coderun.LIMIT.gap = 0")
    pg.evaluate("EC.coding.open('cpp', 'k', {'main.cpp': 'const char* password = \"hunter2hunter2\";\\nint main() {}'})"); pg.click('#cdrun'); pg.wait_for_selector('.cdsure'); check('coding: warns about a password', 'main.cpp:1' in pg.inner_text('.cdsure')); pg.keyboard.press('Escape'); check('coding: the password was not sent', len(sent) == 1)
    r = run('cpp', {'main.cpp': 'int main() { // broken\n  return y;\n}\n'}); check('coding: compiler errors are placed', 'main.cpp:2:10' in r and 'did not compile' in r and '1 error' in pg.inner_text('#cdstat'), r)
    # projects and files
    pg.click('#cdt [data-l="python"]'); pg.click('#cdfs .lnew'); pg.keyboard.type('../evil<b>.py'); pg.keyboard.press('Enter'); check('coding: a bad file name is refused', pg.evaluate("Object.keys(EC.coding.project.files).join()") == 'main.py')
    pg.fill('.cdnm input', 'part'); pg.keyboard.press('Enter'); check('coding: a new file gets its ending', pg.evaluate("EC.coding.project.open") == 'part.py'); pg.click('#cdfs [data-del="part.py"]'); pg.click('#toast button'); check('coding: a deleted file comes back with Undo', pg.evaluate("'part.py' in EC.coding.project.files"))
    pg.evaluate("EC.coding.open('cpp', 'wide', {'main.cpp': 'int x; // ' + 'long '.repeat(90)})"); pg.wait_for_timeout(200); w = pg.evaluate("(() => { const d = document.querySelector('#cdhosts .dbed:not([hidden])'), s = d.querySelector('.cm-scroller'), g = d.querySelector('.cm-gutters'); s.scrollLeft = 200; const r = g.getBoundingClientRect(), c = getComputedStyle(g).backgroundColor; return [s.scrollLeft, g.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 12)), !/rgba|\\/|transparent/.test(c), c]; })()"); check('coding: code that is scrolled sideways goes behind the line numbers', w[0] == 200 and w[1] and w[2], str(w)); pg.click('#cdt [data-l="python"]')
    pg.click('#cdnew'); pg.wait_for_selector('.cdsure input'); pg.fill('.cdsure input', 'Sheet 4'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150); check('coding: New asks for a name', pg.evaluate('EC.coding.project.name') == 'Sheet 4'); pg.wait_for_selector('#cdhosts .cm-content'); pg.click('#cdhosts .dbed:not([hidden]) .cm-content'); pg.keyboard.press('Control+a'); pg.keyboard.type('import math\nx = math.sq'); pg.wait_for_selector('.cm-tooltip-autocomplete'); check('coding: suggestions know the library', 'sqrt' in pg.inner_text('.cm-tooltip-autocomplete')); pg.wait_for_timeout(200); pg.keyboard.press('Tab'); pg.keyboard.type('2'); pg.wait_for_timeout(500)
    check('coding: a suggestion is taken with Tab', pg.evaluate("EC.coding.project.files['main.py']") == 'import math\nx = math.sqrt(2)', pg.evaluate("EC.coding.project.files['main.py']"))
    pg.evaluate("(() => { const s = JSON.parse(localStorage.getItem('ec.code')); s.P.push({id: '<img>', lang: 'constructor', files: {}}, {id: 'zzzz1', lang: 'python', name: '<img src=x onerror=window.PWN=1>', files: {'main.py': 'print(1)', '../x.py': 'bad', '<b>.py': 'bad'}, at: 9e15}); s.last = {python: 'zzzz1'}; addEventListener('pagehide', () => localStorage.setItem('ec.code', JSON.stringify(s))); })()"); pg.reload(); pg.wait_for_function("window.EC && EC.coding && EC.coding.project"); pg.click('#cdlist'); pg.wait_for_timeout(200)
    check('coding: work is kept, and a tampered store is cleaned', pg.evaluate("EC.coding.state.P.some(p => p.files['part.py'] !== undefined) && EC.coding.project.id === 'zzzz1' && Object.keys(EC.coding.project.files).join() === 'main.py' && EC.coding.state.P.every(p => p.lang !== 'constructor') && !window.PWN && !document.querySelector('#cdbox img')"))
    pg.click('#cdrun'); pg.wait_for_function(idle, timeout=20000); check('coding: Python without internet says so', 'could not be loaded' in out(), out())
    check('coding: the page has rules against foreign scripts', "object-src 'none'" in pg.evaluate("document.querySelector('meta[http-equiv=Content-Security-Policy]').content"))
    e2 = [e for e in errs if 'foo is not defined' not in e and 'ERR_FAILED' not in e and 'Content Security Policy' not in e and 'sandbox' not in e.lower() and 'initiate navigation' not in e and '<img' not in e and 'x:0' not in e]; check('coding: no page errors', not e2, str(e2[:3])); c.close()
    c, pg, errs, bad = open_page(browser, base, **{k: v for k, v in PHONE.items()}); go(pg, 'code'); pg.click('#cdt [data-l="js"]'); check('coding phone: fits', pg.evaluate("document.documentElement.scrollWidth <= innerWidth")); pg.wait_for_timeout(200); r = pg.evaluate("(() => { const q = s => document.querySelector(s).getBoundingClientRect(); return [q('#cdt').bottom <= q('.cdbar').top + 1, q('.cdbar').bottom <= q('#cdfs').top + 1, [...document.querySelectorAll('#cdt button, .cdbar .btn, .cdbar .inp')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && b.scrollWidth <= b.clientWidth + 1; })]; })()"); check('coding phone: every language and button is in sight, and the file tabs start under them', all(r), str(r)); c.close()


def terminal(browser, base):
    """The terminal of the Coding screen: C++ is compiled here and talks with the person. The compiler (about 22 MB) comes from the internet, or from the folder in EC_CXX"""
    import subprocess, urllib.request, zipfile
    # the browser takes the compiler from this folder through the test server: handing 100 MB over the wire of the test driver takes minutes on a busy machine
    C = 'cpp'; os.makedirs(CXX, exist_ok=True); spec = json.loads(subprocess.run(['node', '-e', "const c = require('./js/codecc.js'); console.log(JSON.stringify([c.URL0, Object.keys(c.ASSETS)]))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    for n in spec[1]:
        if not os.path.exists(os.path.join(CXX, n)):
            with urllib.request.urlopen(urllib.request.Request(spec[0] + n, headers={'User-Agent': 'test'})) as q: open(os.path.join(CXX, n), 'wb').write(q.read())
    here = "(() => { const f = window.fetch, U = %s; window.CXX = 0; window.fetch = (u, o) => { if (String(u).startsWith(U)){ window.CXX++; u = '__cxx/' + String(u).slice(U.length); } return f(u, o); }; })()" % json.dumps(spec[0]); cdn = lambda r: r.abort()
    c, pg, errs, bad = open_page(browser, base, viewport={'width': 1280, 'height': 820}); pg.route('https://cdn.jsdelivr.net/**', cdn); pg.evaluate(here); sent = []; pg.route('https://godbolt.org/**', lambda r: (sent.append(1), r.abort()))
    go(pg, 'code'); out = lambda: pg.evaluate("document.querySelector('#cdo').textContent"); idle = "!document.querySelector('#cdrun').disabled"; asks = "!document.querySelector('#cdask').hidden"; T = 60000
    has = lambda s: pg.wait_for_function("s => document.querySelector('#cdo').textContent.includes(s)", arg=s, timeout=T)
    def start(lang, files): pg.evaluate("([l, f]) => EC.coding.open(l, 't', f)", [lang, files]); pg.click('#cdrun')
    def say(*L):
        for a in L: pg.wait_for_function(asks, timeout=T); pg.fill('#cdans', a); pg.keyboard.press('Enter')
    def end(): pg.wait_for_function(idle, timeout=T); pg.wait_for_timeout(120); return out()
    game = lambda lang, n: pg.evaluate("([l, n]) => EC.codedata[l].find(q => q[0].startsWith('Game') && q[0].includes(n))[1]", [lang, n])
    start(C, game(C, 'XO')); say('1', '4', '1', 'x', '2', '5'); r = out(); say('3'); r = end(); check('terminal: a C++ game of XO is played to its end', '  X | X | X\n' in r and 'X wins!' in r and r.count('Tic-tac-toe') == 1, r); check('terminal: nothing went to the compiler service', not sent)
    n = pg.evaluate('CXX'); start(C, game(C, 'snake')); has('Score 0'); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(300); check('terminal: the compiler is not fetched twice', n > 0 and pg.evaluate('CXX') == n); check('terminal: keys go to the program', pg.evaluate("document.activeElement.id") == 'cdo'); pg.keyboard.press('Escape'); r = end(); L = [i for i, l in enumerate(r.split('\n')) if l.startswith('#') and 'O' in l]; check('terminal: the snake turned with the arrow', len(L) > 1 and 'Game over' in r, r); check('terminal: colours', pg.evaluate("!!document.querySelector('#cdo .tf10')"))
    start(C, {'main.cpp': '#include <bits/stdc++.h>\n#include "part.h"\nusing namespace std;\nint main() {\n  try { vector<int> v(3); v.at(5) = 1; } catch (const out_of_range&) { cout << "caught\\n"; }\n  ifstream f("in.txt"); int a, s = 0; while (f >> a) s += a; ofstream("out.txt") << twice(s);\n  string l; while (getline(cin, l)) cout << "[" << l << "]\\n"; cout << "end\\n"; return 2;\n}\n', 'part.h': 'int twice(int);\n', 'part.cpp': 'int twice(int a) { return 2 * a; }\n', 'in.txt': '1 2 3'}); say('a b', ''); pg.wait_for_function(asks); pg.keyboard.press('Control+d'); r = end()
    check('terminal: exceptions, files, two parts, end of input', 'caught\na b\n[a b]\n\n[]\nend' in r and 'code 2' in r and pg.evaluate("EC.coding.project.files['out.txt']") == '12', r)
    start(C, {'main.cpp': 'int main() {\n  int x = y;\n}\n'}); r = end(); check('terminal: a mistake is placed', 'main.cpp:2:11' in r and 'did not compile' in r and '1 error' in pg.inner_text('#cdstat'), r)
    start(C, {'main.cpp': 'int main() { int* p = (int*)0x7ffffff0; *p = 3; }\n'}); r = end(); check('terminal: a wrong pointer is explained', 'segmentation fault' in r and 'main()' in r, r)
    start(C, {'a.cpp': 'int f() { return 1; }\n', 'main.cpp': '// main\n'}); r = end(); check('terminal: no main', 'no main()' in r, r)
    start(C, {'main.cpp': '#include <SFML/Graphics.hpp>\nint main() {}\n'}); r = end(); check('terminal: a window library says why', 'no window here' in r, r)
    start('c', {'main.c': '#include <stdio.h>\n#include <conio.h>\nvoid gotoxy(int x, int y) { printf("<%d,%d>", x, y); }\nvoid main() { int a; char s[9]; printf("in: "); scanf("%d %8s", &a, s); gotoxy(a, 1); printf("%s, key: ", s); a = getch(); printf("%d\\n", a); while (1); }\n'}); pg.wait_for_function(asks, timeout=T); pg.evaluate("(() => { const d = new DataTransfer(); d.setData('text', '7\\nabc\\n'); document.querySelector('#cdans').dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true})); })()"); has('key: '); pg.wait_for_function("document.activeElement.id === 'cdo'"); pg.keyboard.press('k'); has('107'); check('terminal: C, two lines pasted, one key, own gotoxy', '<7,1>abc, key: 107' in out(), out()); pg.keyboard.press('Control+c'); r = end(); check('terminal: Ctrl+C stops the program', 'Stopped.' in r, r)
    pg.evaluate("EC.codebox.replay = true"); start(C, {'main.cpp': '#include <iostream>\n#include <cstdlib>\n#include <ctime>\nint main() { srand(time(0)); int k = rand(), a, b; std::cout << "a? "; std::cin >> a; int q = k; std::cout << "b? "; std::cin >> b; std::cout << a + b << (q == k) << "\\n"; }\n'}); say('3', '4'); r = end(); pg.evaluate("EC.codebox.replay = false"); check('terminal: a browser that cannot wait still asks', r.startswith('a? 3\nb? 4\n71\nFinished'), r)
    # programs as a course writes them: no #include, x++ with operator++() only, i after its loop, memory that was deleted
    start(C, {'main.cpp': 'class Row {\n int *v;\npublic:\n Row(int a) {\n  v = new int[3];\n  for (int i = 0; i < 2; i++) v[i] = a;\n  v[i] = 7;\n }\n ~Row() { delete v; }\n void operator ++ () { v[0]++; }\n void show() { cout << v[0] << " " << v[2] << endl; }\n};\nvoid look(Row r) { }\nvoid main() {\n Row r(4); r++; r.show();\n look(r);\n r.show();\n int k; cout << k << endl;\n}\n'}); r = end()
    check('terminal: an exam program runs as it is printed', '5 7\n-572662307 -572662307\n-858993460\n' in r and 'already deleted' in r and 'deleted twice' in r and 'never given a value' in r and 'Finished' in r, r); check('terminal: what was let through is said', 'main.cpp:7: warning: i belongs' in r and 'operator++(int)' in r and 'main.cpp:1: warning: there is no #include' in r, r)
    start(C, {'main.cpp': '#include <iostream>\nusing namespace std;\nclass N { public: int v; N *next; };\nint main() { N *p = NULL; cout << "a" << endl; cout << p->v; cout << "b"; }\n'}); r = end(); check('terminal: a NULL pointer stops the program', 'a\n' in r and 'NULL was used' in r and 'ab' not in r.replace('\n', ''), r)
    start(C, {'main.cpp': '#include <iostream>\nusing namespace std;\nint main() { char **w = new char*[2]; char a[4]; for (int i = 0; i < 2; i++) { w[i] = new char[20]; cin >> w[i]; } cin >> a; cout << w[1] << "," << w[0] << "," << a << endl; }\n'}); say('pen  book', 'letters'); r = end(); check('terminal: words are read into char *', 'book,pen,let\n' in r and 'Finished' in r, r)
    start(C, {'main.cpp': '#include <iostream>\n#include <conio.h>\nusing namespace std;\nvoid main() {\n unsigned char X[24][80]; int c = 5;\n for (;;) {\n  for (; !_kbhit();) {\n   for (int r = 0; r < 24; r++) for (int k = 0; k < 80; k++) X[r][k] = r == 0 || r == 23 ? 205 : \' \';\n   X[0][79] = 187; X[1][79] = 186; X[9][c] = 1;\n   system("cls");\n   for (int r = 0; r < 24; r++) for (int k = 0; k < 80; k++) cout << X[r][k];\n  }\n  if (_getch() == \'d\') c++; else return;\n }\n}\n'}); has('\u263a'); pg.keyboard.press('d'); pg.keyboard.press('d'); pg.wait_for_timeout(500)
    r = pg.evaluate("(() => { const h = document.querySelector('#cdo'), R = [...h.querySelectorAll('.tr')].map(e => e.textContent.replace(/\\n$/, '')); return [R.length, R[0], R[1].length, R[1][79], R[9].indexOf('\u263a'), h.scrollWidth - h.clientWidth]; })()"); pg.keyboard.press('q'); end()
    check('terminal: a screen of 80 places with the letters of the old console, all of it in view', r[:5] == [24, '\u2550' * 79 + '\u2557', 80, '\u2551', 7] and r[5] <= 1, str(r))
    # a project from outside: a .zip with folders, its own name for the file with main, old Arabic letters, and things that do not belong
    d = tempfile.mkdtemp(); z = os.path.join(d, 'My_Game.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as q:
        q.writestr('My_Game/src/game.cpp', '#include "../include/board.h"\n#include <iostream>\nint main() { std::cout << "\u0645\u0631\u062d\u0628\u0627 " << score() << "\\n"; }\n'.encode('cp1256')); q.writestr('My_Game/src/board.cc', '#include "board.h"\nint score() { return 42; }\n'); q.writestr('My_Game/include/board.h', '#pragma once\nint score();\n'); q.writestr('My_Game/Debug/game.exe', b'MZ\0\0'); q.writestr('My_Game/My_Game.sln', 'x')
    pg.set_input_files('#cdfile', z); pg.wait_for_function("EC.coding.project.name === 'My Game'"); check('terminal: a .zip opens as a project', sorted(pg.evaluate("Object.keys(EC.coding.project.files)")) == ['board.cpp', 'board.h', 'main.cpp']); pg.click('#cdrun'); has('42'); r = end(); check('terminal: and it runs', '\u0645\u0631\u062d\u0628\u0627 42' in r, r)
    pg.click('#cdbig'); check('terminal: Expand hides the code', not pg.is_visible('.cded') and pg.is_visible('#cdo')); pg.click('#cdbig'); check('terminal: and brings it back', pg.is_visible('.cded'))
    e2 = [e for e in errs if 'ERR_FAILED' not in e]; check('terminal: no page errors', not e2, str(e2[:3])); c.close()
    c, pg, errs, bad = open_page(browser, base, **{k: v for k, v in PHONE.items()}); pg.route('https://cdn.jsdelivr.net/**', cdn); pg.evaluate(here); go(pg, 'code'); start(C, game(C, 'snake')); has('Score 0'); pg.tap('#cdkeys [data-k=ArrowDown]'); pg.wait_for_timeout(200); f = pg.evaluate("document.documentElement.scrollWidth <= innerWidth"); pg.tap('#cdkeys [data-k=Escape]'); r = end(); check('terminal phone: keys on the screen', f and 'Game over' in r and pg.is_hidden('#cdkeys'), r)
    start(C, game(C, 'XO')); say('1'); pg.wait_for_function(asks); check('terminal phone: the question is in view', pg.evaluate("(() => { const r = document.querySelector('#cdans').getBoundingClientRect(), w = document.querySelector('#cdw').getBoundingClientRect(); return r.top >= w.top && r.bottom <= w.bottom; })()")); c.close()


def main():
    base = os.environ.get('BASE_URL')
    httpd = None
    if not base:
        base, httpd = serve()
    base = base if base.endswith('/') else base + '/'
    print('Testing', base)
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=['--js-flags=--wasm-enforce-bounds-checks'])   # some containers lose the tab when WebAssembly reaches outside its memory
        PHONE.update(p.devices['iPhone 13'])
        parts = {'coding': lambda: coding(b, base), 'terminal': lambda: terminal(b, base), 'desktop': lambda: desktop(b, base), 'bench': lambda: bench(b, base), 'logic': lambda: logic(b, base), 'wiring': lambda: wiring(b, base), 'paper': lambda: paper(b, base), 'screens': lambda: screens(b, base), 'db': lambda: database(b, base), 'sheets': lambda: sheets(b, base), 'study': lambda: (study(b, base), timetable(b, base)),
                 'phones': lambda: [phone(b, base, {'name': dev, 'ctx': dict(p.devices[dev])}) for dev in ('iPhone 13', 'Pixel 7', 'iPhone SE', 'iPhone 13 landscape')]}
        for part in sys.argv[1:] or parts:   # a phone name runs that phone only, e.g.  ui_test.py 'Pixel 7'
            parts[part]() if part in parts else phone(b, base, {'name': part, 'ctx': dict(p.devices[part])})
        b.close()
    if httpd:
        httpd.shutdown()
    total = passed + len(failed)
    print(f'{passed}/{total} UI checks passed')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
