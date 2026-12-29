'use strict';
// Writes the printable formula summaries: node tools/make-sheets.js  (needs Playwright). One A4 file per lesson and one with all of them, in pdf/.
const {chromium} = require('playwright'), path = require('path'), fs = require('fs'), dir = path.join(__dirname, '..');
const css = `@page{size:A4;margin:11mm 11mm 12mm}html,body{background:#fff!important;height:auto!important;overflow:visible!important;display:block!important;color:#111;margin:0;padding:0}
body *{animation:none!important}.sheet{font:10.4pt/1.38 var(--ui,sans-serif);break-after:page}.sheet:last-child{break-after:auto}.sheet h1{font-size:18pt;margin:0;color:#111;letter-spacing:0}.sheet .sub{font-size:8.6pt;color:#444;margin:3px 0 9px;padding-bottom:7px;border-bottom:1.5pt solid #111}
.sheet .pics{display:flex;gap:8px;margin-bottom:9px}.sheet .pics svg{flex:1;min-width:0;height:34mm;background:#fff}.cols{columns:2;column-gap:7mm}.fsg{break-inside:avoid;margin:0 0 9px;border:.6pt solid #bbb;border-radius:5px;padding:6px 9px 7px;background:none}.fsg h4{margin:0 0 3px;font-size:10.6pt;color:#111}.fsr{display:grid;grid-template-columns:29% 1fr;gap:8px;align-items:center;padding:3px 0;border-top:.4pt solid #ddd}.fsr>span{font-size:8.7pt;color:#444;line-height:1.25}.fst ul{margin:2px 0;padding-left:16px}.sheet .fr,.sheet .frac{color:#111}
.s-bolt{font-size:9.7pt;line-height:1.3}.s-bolt .pics svg{height:25mm}.s-bolt .fsr{padding:2px 0}.s-bolt .fsg{margin-bottom:6px;padding:4px 9px}`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.goto('file://' + path.join(dir, 'index.html')); await p.waitForFunction(() => window.EC && EC.mechsheet && EC.frac && EC.sheet);
  const keys = await p.evaluate(() => Object.keys(EC.mechsheet.SHEET)); fs.mkdirSync(path.join(dir, 'pdf'), {recursive: true});
  await p.evaluate(css => { const M = EC.mechsheet, S = EC.sheet, st = document.createElement('style'); document.documentElement.dataset.theme = 'light';
    const line = t => EC.frac.stepHTML(S.sub(t.replace(/</g, '&lt;').replace(/>/g, '&gt;'))), txt = t => { const d = document.createElement('div'); d.innerHTML = S.sub(t); EC.frac.fracify(d); return d.innerHTML; };
    window.SH = t => `<article class="sheet s-${t}"><h1>${M.NAMES[t]}: formula summary</h1><p class="sub">${txt(M.SHEET[t].sym)}</p><div class="pics">${M.PICS[t].map(k => EC.mechfig.pic(k)).join('')}</div><div class="cols">${M.html(t, line, txt)}</div></article>`; st.textContent = css; document.head.append(st); }, css);
  const out = async (name, ks) => { await p.evaluate(ks => { document.body.className = ''; document.title = 'Machine Design: formula summary'; document.body.innerHTML = ks.map(SH).join(''); }, ks); await p.evaluate(() => document.fonts.ready); await p.pdf({path: path.join(dir, 'pdf', name + '.pdf'), preferCSSPageSize: true, printBackground: true}); console.log(name); };
  for (const k of keys) await out('formulas-' + k, [k]); await out('formulas-machine-design', keys); await b.close();
})();
