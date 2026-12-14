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
APPS = ['calc', 'graph', 'solve', 'circuit', 'elec', 'notes', 'mech', 'tools']
TITLES = {'calc': 'Calculator', 'graph': 'Function Graphs', 'solve': 'Equation Solver',
          'circuit': 'Logic Circuit Simulator', 'elec': 'Electric Circuit Solver',
          'notes': 'Notes', 'mech': 'Machine Design', 'tools': 'Engineering Tools'}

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
    c = browser.new_context(**ctx)
    pg = c.new_page()
    errs, bad = [], []
    host = urlparse(base).netloc
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.on('response', lambda r: urlparse(r.url).netloc == host and r.status >= 400 and bad.append(f'{r.status} {r.url}'))
    pg.goto(base)
    pg.wait_for_load_state('networkidle')
    pg.evaluate('localStorage.clear()')
    pg.reload()
    pg.wait_for_load_state('networkidle')
    return c, pg, errs, bad


def go(pg, app):
    pg.click(f'#dock [data-app="{app}"]')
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
    dock = pg.evaluate("""() => [...document.querySelectorAll('#dock button')].filter(b => b.offsetWidth)
        .map(b => ({t: b.textContent.trim(), w: b.offsetWidth, over: b.scrollWidth > b.clientWidth + 1}))""")
    check(f'{device["name"]}: dock labels fit', not [d for d in dock if d['over']], str(dock))
    check(f'{device["name"]}: dock targets >= 40px', min(d['w'] for d in dock) >= 40, str([d['w'] for d in dock]))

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
