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
import os
import re
import socketserver
import sys
import threading
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAPS = ['hub', 'study']
STUDY = ['home', 'tasks', 'courses', 'calendar', 'focus', 'stats', 'room', 'projects', 'me']
ENG = ['calc', 'graph', 'solve', 'circuit', 'elec', 'notes', 'mech', 'tools', 'dev', 'lab', 'sim']
APPS = MAPS + STUDY + ENG
TITLES = {'home': 'Home', 'tasks': 'Tasks', 'courses': 'Courses', 'focus': 'Focus', 'stats': 'Stats',
          'room': 'Study room', 'projects': 'Projects', 'hub': 'Calculator & tools', 'study': 'Study life', 'calendar': 'Calendar', 'me': 'Me',
          'calc': 'Calculator', 'graph': 'Function Graphs', 'solve': 'Equation Solver',
          'circuit': 'Logic Circuit Simulator', 'elec': 'Electric Circuit Solver',
          'notes': 'Notes', 'mech': 'Machine Design', 'tools': 'Engineering Tools',
          'dev': 'Developer Tools', 'lab': 'Lab (MATLAB-style)', 'sim': 'Arduino Simulator'}

passed, failed = 0, []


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
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{httpd.server_address[1]}/', httpd


class QuietHandler(http.server.SimpleHTTPRequestHandler):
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
            check(f'{a}: mind map branches', n == (11 if a == 'hub' else 9), str(n))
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
    def lab_ready():
        pg.wait_for_function("document.querySelector('#lstat').textContent.startsWith('Ready')", timeout=20000)
    pg.click('#lcmd')
    pg.keyboard.type('A = magic(3); d = det(A)')
    pg.keyboard.press('Enter')
    lab_ready()
    check('lab: command runs', 'd = -360' in pg.inner_text('#lout'), pg.inner_text('#lout')[-120:])
    pg.keyboard.type('x = linspace(0, 2*pi); plot(x, sin(x)); title("sine")')
    pg.keyboard.press('Enter')
    lab_ready()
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
    lab_ready()
    check('lab: errors shown in red', pg.locator('#lout .err').count() >= 1)
    pg.select_option('#lex', 'Symbolic math')
    lab_ready()
    check('lab: symbolic example', '3*x^2 - 12*x + 11' in pg.inner_text('#lout'), pg.inner_text('#lout')[-200:])
    pg.select_option('#lex', 'Control: step & Bode')
    lab_ready()
    check('lab: control example', 'Continuous-time transfer function.' in pg.inner_text('#lout'))
    check('lab: two figures', pg.locator('#lfigbar [data-fig]').count() >= 2)
    pg.click('#lcmd')
    pg.keyboard.type('k = 0; while true, k = k + 1; end')
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(800)
    check('lab: endless loop keeps the page alive', pg.evaluate('1 + 1') == 2 and pg.is_enabled('#lstop'))
    pg.click('#lstop')
    pg.wait_for_timeout(300)
    check('lab: stop', 'terminated' in pg.inner_text('#lout') and pg.text_content('#lstat').startswith('Ready'))
    pg.click('#lrun')
    lab_ready()
    check('lab: editor file runs', 'm = ' in pg.inner_text('#lout'), pg.inner_text('#lout')[-120:])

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
    pg.click('#c3d'); pg.wait_for_timeout(300)
    check('logic: flip-flop circuits explain that 3D / chips need plain gates', 'only in this simulator' in pg.inner_text('body') and not pg.evaluate("!!document.querySelector('.l3d:not([hidden])')"))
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
    pg.fill('#arsrc', 'void setup() {\n  int x = 5\n}\nvoid loop() {}')
    pg.click('#arrun'); pg.wait_for_timeout(400)
    check('sim: compile error with its line', pg.locator('#arerr').is_visible() and 'line 3' in pg.inner_text('#arerr'), pg.inner_text('#arerr'))
    pg.click('#arstop') if pg.is_enabled('#arstop') else None

    # machine design: an example fills results
    go(pg, 'mech')
    opts = pg.eval_on_selector_all('#mex option', 'o => o.map(x => x.value).filter(Boolean)')
    if opts:
        pg.select_option('#mex', opts[0])
        pg.wait_for_timeout(400)
    check('mech: results shown', pg.inner_text('#mres').strip() != '')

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


def main():
    base = os.environ.get('BASE_URL')
    httpd = None
    if not base:
        base, httpd = serve()
    base = base if base.endswith('/') else base + '/'
    print('Testing', base)
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        desktop(b, base)
        study(b, base)
        timetable(b, base)
        for dev in ('iPhone 13', 'Pixel 7', 'iPhone SE'):
            phone(b, base, {'name': dev, 'ctx': p.devices[dev]})
        land = dict(p.devices['iPhone 13 landscape'])
        phone(b, base, {'name': 'iPhone 13 landscape', 'ctx': land})
        b.close()
    if httpd:
        httpd.shutdown()
    total = passed + len(failed)
    print(f'{passed}/{total} UI checks passed')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
