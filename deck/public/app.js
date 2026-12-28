/* App logos: simple-icons (CC0). The logos belong to their owners. */
const ICONS = {
  claude: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/></svg>',
  edge: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.86 17.86q.14 0 .25.12.1.13.1.25t-.11.33l-.32.46-.43.53-.44.5q-.21.25-.38.42l-.22.23q-.58.53-1.34 1.04-.76.51-1.6.91-.86.4-1.74.64t-1.67.24q-.9 0-1.69-.28-.8-.28-1.48-.78-.68-.5-1.22-1.17-.53-.66-.92-1.44-.38-.77-.58-1.6-.2-.83-.2-1.67 0-1 .32-1.96.33-.97.87-1.8.14.95.55 1.77.41.82 1.02 1.5.6.68 1.38 1.21.78.54 1.64.9.86.36 1.77.56.92.2 1.8.2 1.12 0 2.18-.24 1.06-.23 2.06-.72l.2-.1.2-.05zm-15.5-1.27q0 1.1.27 2.15.27 1.06.78 2.03.51.96 1.24 1.77.74.82 1.66 1.4-1.47-.2-2.8-.74-1.33-.55-2.48-1.37-1.15-.83-2.08-1.9-.92-1.07-1.58-2.33T.36 14.94Q0 13.54 0 12.06q0-.81.32-1.49.31-.68.83-1.23.53-.55 1.2-.96.66-.4 1.35-.66.74-.27 1.5-.39.78-.12 1.55-.12.7 0 1.42.1.72.12 1.4.35.68.23 1.32.57.63.35 1.16.83-.35 0-.7.07-.33.07-.65.23v-.02q-.63.28-1.2.74-.57.46-1.05 1.04-.48.58-.87 1.26-.38.67-.65 1.39-.27.71-.42 1.44-.15.72-.15 1.38zM11.96.06q1.7 0 3.33.39 1.63.38 3.07 1.15 1.43.77 2.62 1.93 1.18 1.16 1.98 2.7.49.94.76 1.96.28 1 .28 2.08 0 .89-.23 1.7-.24.8-.69 1.48-.45.68-1.1 1.22-.64.53-1.45.88-.54.24-1.11.36-.58.13-1.16.13-.42 0-.97-.03-.54-.03-1.1-.12-.55-.1-1.05-.28-.5-.19-.84-.5-.12-.09-.23-.24-.1-.16-.1-.33 0-.15.16-.35.16-.2.35-.5.2-.28.36-.68.16-.4.16-.95 0-1.06-.4-1.96-.4-.91-1.06-1.64-.66-.74-1.52-1.28-.86-.55-1.79-.89-.84-.3-1.72-.44-.87-.14-1.76-.14-1.55 0-3.06.45T.94 7.55q.71-1.74 1.81-3.13 1.1-1.38 2.52-2.35Q6.68 1.1 8.37.58q1.7-.52 3.58-.52Z"/></svg>',
  vs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.583.063a1.5 1.5 0 00-1.032.392 1.5 1.5 0 00-.001 0A.88.88 0 0016.5.5L8.528 9.316 3.875 5.5l-.407-.35a1 1 0 00-1.024-.154 1 1 0 00-.012.005l-1.817.75a1 1 0 00-.077.036 1 1 0 00-.047.028 1 1 0 00-.038.022 1 1 0 00-.048.034 1 1 0 00-.03.024 1 1 0 00-.044.036 1 1 0 00-.036.033 1 1 0 00-.032.035 1 1 0 00-.033.038 1 1 0 00-.035.044 1 1 0 00-.024.034 1 1 0 00-.032.05 1 1 0 00-.02.035 1 1 0 00-.024.05 1 1 0 00-.02.045 1 1 0 00-.016.044 1 1 0 00-.016.047 1 1 0 00-.015.055 1 1 0 00-.01.04 1 1 0 00-.008.054 1 1 0 00-.006.05A1 1 0 000 6.668v10.666a1 1 0 00.615.917l1.817.764a1 1 0 001.035-.164l.408-.35 4.653-3.815 7.973 8.815a1.5 1.5 0 00.072.065 1.5 1.5 0 00.057.05 1.5 1.5 0 00.058.042 1.5 1.5 0 00.063.044 1.5 1.5 0 00.065.038 1.5 1.5 0 00.065.036 1.5 1.5 0 00.068.031 1.5 1.5 0 00.07.03 1.5 1.5 0 00.073.025 1.5 1.5 0 00.066.02 1.5 1.5 0 00.08.02 1.5 1.5 0 00.068.014 1.5 1.5 0 00.075.01 1.5 1.5 0 00.075.008 1.5 1.5 0 00.073.003 1.5 1.5 0 00.077 0 1.5 1.5 0 00.078-.005 1.5 1.5 0 00.067-.007 1.5 1.5 0 00.087-.015 1.5 1.5 0 00.06-.012 1.5 1.5 0 00.08-.022 1.5 1.5 0 00.068-.02 1.5 1.5 0 00.07-.028 1.5 1.5 0 00.09-.037l4.944-2.377a1.5 1.5 0 00.476-.362 1.5 1.5 0 00.09-.112 1.5 1.5 0 00.004-.007 1.5 1.5 0 00.08-.125 1.5 1.5 0 00.062-.12 1.5 1.5 0 00.009-.017 1.5 1.5 0 00.04-.108 1.5 1.5 0 00.015-.037 1.5 1.5 0 00.03-.107 1.5 1.5 0 00.009-.037 1.5 1.5 0 00.017-.1 1.5 1.5 0 00.008-.05 1.5 1.5 0 00.006-.09 1.5 1.5 0 00.004-.08V3.942a1.5 1.5 0 000-.003 1.5 1.5 0 000-.032 1.5 1.5 0 00-.01-.15 1.5 1.5 0 00-.84-1.17L18.206.21a1.5 1.5 0 00-.622-.146zM18 6.92v10.163l-6.198-5.08zM3 8.574l3.099 3.427-3.1 3.426z"/></svg>',
  vscode: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23.15 2.587L18.21.21a1.494 1.494 0 0 0-1.705.29l-9.46 8.63-4.12-3.128a.999.999 0 0 0-1.276.057L.327 7.261A1 1 0 0 0 .326 8.74L3.899 12 .326 15.26a1 1 0 0 0 .001 1.479L1.65 17.94a.999.999 0 0 0 1.276.057l4.12-3.128 9.46 8.63a1.492 1.492 0 0 0 1.704.29l4.942-2.377A1.5 1.5 0 0 0 24 20.06V3.939a1.5 1.5 0 0 0-.85-1.352zm-5.146 14.861L10.826 12l7.178-5.448v10.896z"/></svg>',
  telegram: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>',
  files: '<svg class="ln" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 18.5v-13a1 1 0 0 1 1-1h5.2l2.3 2.6h9.5a1 1 0 0 1 1 1v10.4a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1zM2.5 10.5h19"/></svg>',
  app: '<svg class="ln" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M3 9h18"/></svg>'
};

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const put = (el, html) => { if (el._h !== html){ el._h = html; el.innerHTML = html; } };
const has = v => v != null && v !== '';
const GB = 1024 ** 3;
const size = b => b >= 1000 * GB ? (b / GB / 1024).toFixed(1) + ' TB' : b >= 10 * GB ? Math.round(b / GB) + ' GB' : b >= GB ? (b / GB).toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB';
const rate = b => !has(b) ? 'measuring' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB/s' : Math.round(b / 1e3) + ' KB/s';
const span = m => m >= 1440 ? Math.floor(m / 1440) + ' d ' + Math.floor(m % 1440 / 60) + ' h' : m >= 60 ? Math.floor(m / 60) + ' h ' + Math.round(m % 60) + ' min' : Math.round(m) + ' min';
const facts = l => l.filter(x => has(x[1])).map(([k, v]) => `<span>${k} <b>${esc(v)}</b></span>`).join('');

/* ---------- theme, clock, sky ---------- */
const root = document.documentElement;
let theme = 'dark'; try{ theme = localStorage.getItem('deck.theme') || 'dark'; }catch(e){}
function setTheme(t){ theme = t; root.dataset.theme = t; try{ localStorage.setItem('deck.theme', t); }catch(e){} document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#000000' : '#f3f2ed'; sky(); }
function sky(){
  const c = $('space'), d = Math.min(devicePixelRatio || 1, 2), w = c.width = innerWidth * d, h = c.height = innerHeight * d, x = c.getContext('2d');
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++){
    const px = r() * w, py = r() * h, big = r() > .96, a = big ? .75 : .12 + r() * .4, warm = r() > .95;
    x.fillStyle = theme === 'dark' ? (warm ? `rgba(255,110,64,${a})` : `rgba(235,242,255,${a})`) : `rgba(10,14,20,${a * .5})`;
    x.beginPath(); x.arc(px, py, (big ? 1.3 : .6) * d, 0, 7); x.fill();
  }
}
addEventListener('resize', sky);
$('theme').onclick = () => setTheme(theme === 'dark' ? 'light' : 'dark');
if (!root.requestFullscreen || navigator.standalone || matchMedia('(display-mode: standalone)').matches) $('full').hidden = true;
$('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen().catch(() => toast('This browser does not allow full screen. Use Add to Home Screen instead.'));
const clock = () => { $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
setInterval(clock, 1000);
let tt; function toast(t){ const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, 4200); }

/* ---------- traces: the last 60 seconds, touch to read a value ---------- */
const N = 60;
function plot(el, series, fmt, top){
  const data = series.map(() => []); let at = null;
  el.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="100" y1="100" y2="100"/><line x1="0" x2="100" y1="50" y2="50"/><line x1="0" x2="100" y1="0" y2="0"/>' + series.map(c => `<path class="${c}"/>`).join('') + '<line class="x" y1="0" y2="100" visibility="hidden"/></svg><output hidden></output>';
  const paths = el.querySelectorAll('path'), x = el.querySelector('.x'), out = el.querySelector('output');
  function draw(){
    const max = top || Math.max(1e5, ...data.flat()) * 1.1;
    data.forEach((d, i) => paths[i].setAttribute('d', d.map((v, k) => (k ? 'L' : 'M') + (100 * (N - d.length + k) / (N - 1)).toFixed(2) + ' ' + (100 - 100 * Math.min(v, max) / max).toFixed(2)).join('')));
    const n = data[0].length, k = at == null ? -1 : Math.round(at * (N - 1)) - (N - n);
    if (at == null || k < 0 || k >= n){ out.hidden = true; x.setAttribute('visibility', 'hidden'); return; }
    x.setAttribute('visibility', 'visible'); x.setAttribute('x1', at * 100); x.setAttribute('x2', at * 100);
    out.hidden = false; out.textContent = fmt(data.map(d => d[k])) + (n - 1 - k ? ', ' + (n - 1 - k) + ' s ago' : ', now');
    if (at > .5){ out.style.left = 'auto'; out.style.right = (100 - at * 100) + '%'; } else { out.style.right = 'auto'; out.style.left = at * 100 + '%'; }
  }
  const move = e => { const b = el.getBoundingClientRect(); at = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); draw(); };
  el.addEventListener('pointerdown', move); el.addEventListener('pointermove', move);
  for (const v of ['pointerleave', 'pointercancel']) el.addEventListener(v, () => { at = null; draw(); });
  return { add(vals){ vals.forEach((v, i) => { data[i].push(v || 0); if (data[i].length > N) data[i].shift(); }); draw(); }, clear(){ data.forEach(d => { d.length = 0; }); } };
}
const cplot = plot($('cplot'), [''], v => v[0] + '%', 100);
const nplot = plot($('nplot'), ['', 'b'], v => rate(v[0]) + ' down, ' + rate(v[1]) + ' up');

/* ---------- keys ---------- */
let keys = [], openNow = new Set();
function drawKeys(k){
  // Visual Studio and VS Code: when only one is installed, show only that one
  const ok = id => k.keys.some(a => a.id === id && a.installed);
  keys = k.keys.filter(a => a.installed || !k.ready || !((a.id === 'vs' && ok('vscode')) || (a.id === 'vscode' && ok('vs'))));
  $('keys').innerHTML = keys.map(a => `<button class="key${k.ready && !a.installed ? ' missing' : ''}" data-id="${esc(a.id)}">${ICONS[a.icon] || ICONS.app}<span>${esc(a.label)}</span>${k.ready && !a.installed ? '<small>Not installed</small>' : ''}<i></i></button>`).join('');
}
$('keys').addEventListener('click', async e => {
  const b = e.target.closest('.key'); if (!b || b.classList.contains('busy')) return;
  b.classList.add('busy');
  try{
    await post('/api/open', { id: b.dataset.id });
    b.classList.add('lit'); setTimeout(() => b.classList.remove('lit'), 900);
  }catch(err){ toast(err.message); }
  b.classList.remove('busy');
});
async function post(url, data){
  let r; try{ r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); }catch(e){ throw new Error('The laptop did not answer. Check that JSDeck is running on it and that both are on the same Wi-Fi.'); }
  const o = await r.json().catch(() => ({}));
  if (r.status === 401) return gate('This device is no longer paired');
  if (!r.ok) throw new Error(o.error || 'Something went wrong.');
  return o;
}

/* ---------- readings ---------- */
function show(s){
  const m = s.more || {}, mc = m.machine || {};
  lastAt = Date.now(); online(true);
  $('where').textContent = s.host + (s.demo ? ' (demo readings)' : '');
  $('cname').textContent = (mc.cpu || s.cpu.name || '').replace(/\((R|TM)\)/gi, '').replace(/\s+/g, ' ');
  put($('cload'), s.cpu.load + '<small>%</small>'); cplot.add([s.cpu.load]);
  put($('cfacts'), facts([['Temp', has(m.temp) ? m.temp + ' °C' : null], ['Clock', m.cpuMhz ? (m.cpuMhz / 1000).toFixed(2) + ' GHz' : null], ['On for', span(s.uptime / 60)]]));
  const cs = $('cores'); if (cs.children.length !== s.cpu.cores.length) cs.innerHTML = '<i></i>'.repeat(s.cpu.cores.length);
  s.cpu.cores.forEach((v, i) => cs.children[i].style.setProperty('--v', v / 100));
  const mp = s.mem.used / s.mem.total;
  put($('mload'), Math.round(mp * 100) + '<small>%</small>'); $('mbar').style.setProperty('--v', mp); $('mcard').classList.toggle('warn', mp > .92);
  put($('mfacts'), facts([['Used', (s.mem.used / GB).toFixed(1) + ' GB'], ['Free', ((s.mem.total - s.mem.used) / GB).toFixed(1) + ' GB'], ['Total', (s.mem.total / GB).toFixed(1) + ' GB']]));
  battery(m);
  const g = (m.gpus || []).filter(Boolean).sort((a, b) => (b.load || 0) - (a.load || 0))[0];
  $('gname').textContent = g ? g.name || '' : '';
  put($('gload'), g && has(g.load) ? Math.round(g.load) + '<small>%</small>' : '–'); $('gbar').style.setProperty('--v', g ? (g.load || 0) / 100 : 0);
  put($('gfacts'), g ? facts([['Temp', has(g.temp) ? g.temp + ' °C' : null], ['Memory', has(g.memUsed) ? size(g.memUsed) + (g.memTotal ? ' of ' + size(g.memTotal) : '') : null], ['Power', has(g.watts) ? g.watts.toFixed(1) + ' W' : null]]) : 'Waiting for the laptop');
  const n = m.net;
  $('nname').textContent = n ? (n.ssid || n.name) + (has(n.signal) ? ', signal ' + n.signal + '%' : '') : '';
  if (n){ if (has(n.down)) nplot.add([n.down, n.up]); put($('nfacts'), `<span><b>Down ${rate(n.down)}</b></span><span><b class="b">Up ${rate(n.up)}</b></span>${n.mbps > 0 ? `<span>Link ${n.mbps} Mbps</span>` : ''}`); }
  else put($('nfacts'), 'No network reading yet');
  put($('drives'), (m.drives || []).filter(d => d && d.size).map(d => { const u = 1 - d.free / d.size; return `<div class="${u > .92 ? 'warn' : ''}"><span>${esc(d.name)} ${esc(d.label)}</span><span>${size(d.free)} free</span><span>${size(d.size)}</span><div class="bar" data-v="${u.toFixed(3)}"><i></i></div></div>`; }).join('') || '<div class="none">Waiting for the laptop</div>');
  $('drives').querySelectorAll('.bar').forEach(b => b.firstChild.style.setProperty('--v', b.dataset.v));
  $('sbusy').textContent = m.disk ? 'busy ' + m.disk.busy + '%' : '';
  put($('sfacts'), facts([['Read', m.disk ? rate(m.disk.read) : null], ['Write', m.disk ? rate(m.disk.write) : null]]));
  $('pcount').textContent = m.procCount ? m.procCount + ' running' : '';
  put($('procs'), (m.procs || []).map(p => `<div><span>${esc(p.n)}</span><span>${p.c.toFixed(1)}%</span><span>${size(p.m)}</span></div>`).join('') || '<div class="none">Waiting for the laptop</div>');
  const kv = [['Model', [mc.maker, mc.model].filter(Boolean).join(' ')], ['System', mc.os ? mc.os + ' (' + mc.build + ')' : ''], ['Threads', mc.threads ? mc.cores + ' cores, ' + mc.threads + ' threads' : s.cpu.cores.length], ['Screen', mc.screen], ['Brightness', has(m.brightness) ? m.brightness + '%' : ''],
    ...(m.disks || []).filter(Boolean).map(d => [/^(SSD|HDD)$/.test(d.type) ? d.type : 'Disk', d.name + (d.health ? ', ' + d.health.toLowerCase() : '')])];
  put($('mach'), kv.filter(x => has(x[1])).map(([k, v]) => `<div><span>${k}</span><span>${esc(v)}</span></div>`).join(''));
  openNow = new Set((m.open || []).map(x => x.toLowerCase()));
  for (const b of $('keys').children){ const a = keys.find(k => k.id === b.dataset.id); const on = (a.process || []).some(p => openNow.has(p.toLowerCase())); b.classList.toggle('open', on); b.setAttribute('aria-label', a.label + (on ? ', open on the laptop' : '')); }
}
function battery(m){
  const b = m.battery, c = $('bcard');
  if (!b){ put($('bat'), `<p class="none">${m.machine ? 'This computer reports no battery.' : 'Waiting for the laptop'}</p>`); $('bstate').textContent = ''; c.classList.remove('warn'); return; }
  $('bstate').textContent = b.charging ? 'charging' : b.plugged ? 'plugged in' : 'on battery';
  c.classList.toggle('warn', b.percent <= 20 && !b.plugged);
  put($('bat'), `<div class="big">${b.percent}<small>%</small></div><div class="bar" id="bb"><i></i></div><div class="facts">${facts([[b.charging ? 'Full in' : 'Left', has(b.minutes) ? span(b.minutes) : null], [b.charging ? 'Charging at' : 'Using', has(b.watts) ? Math.abs(b.watts).toFixed(1) + ' W' : null], ['Voltage', has(b.volts) ? b.volts.toFixed(2) + ' V' : null], ['Health', has(b.health) ? b.health + '%' : null], ['Cycles', b.cycles]])}</div>`);
  $('bb').firstChild.style.setProperty('--v', b.percent / 100);
}

/* ---------- Apple Music on the iPad, through Shortcuts ---------- */
const keep = (k, v) => { try{ if (v === undefined) return localStorage.getItem('deck.' + k); localStorage.setItem('deck.' + k, v); }catch(e){ return null; } };
const run = (name, text) => 'shortcuts://run-shortcut?name=' + encodeURIComponent(name) + (text == null ? '' : '&input=text&text=' + encodeURIComponent(text));
// Arabic letters that people type in more than one way count as the same letter
const plain = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '').replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627').replace(/\u0649/g, '\u064a').replace(/\u0629/g, '\u0647');
let songs = [], view = 'songs', artist = null, rows = [], shown = 0, ready = keep('music') === '1';
document.querySelectorAll('[data-run]').forEach(a => { a.href = run(a.dataset.run); });
function picked(s){ $('ptitle').textContent = s[0]; $('partist').textContent = s[1] ? 'Last picked, ' + s[1] : 'Last picked'; }
try{ const p = JSON.parse(keep('picked')); if (p) picked(p); }catch(e){}
async function loadLibrary(){
  try{
    const r = await fetch('/api/music'); if (!r.ok) return;
    const m = await r.json();
    songs = m.songs.map(s => ({ s, k: plain(s.join('\n')) })).sort((a, b) => a.s[0].localeCompare(b.s[0]));
    $('libget').href = run('JSDeck Library', location.origin + '/api/music/import?t=' + m.ticket);
    $('libget').textContent = songs.length ? 'Update songs' : 'Get my songs';
    if ($('lib').open) list();
  }catch(e){}
}
function list(){
  const q = plain($('libq').value.trim()), words = q.split(/\s+/);
  const hit = songs.filter(x => (artist == null || x.s[1] === artist) && words.every(w => x.k.includes(w)));
  const people = view === 'artists' && artist == null;
  if (people){ const n = new Map(); hit.forEach(x => { if (x.s[1]) n.set(x.s[1], (n.get(x.s[1]) || 0) + 1); }); rows = [...n].sort((a, b) => a[0].localeCompare(b[0])); }
  else rows = hit;
  $('libback').hidden = artist == null; $('setup').hidden = true; $('liblist').hidden = false; $('libbar').hidden = false; $('libq').disabled = false;
  $('libcount').textContent = songs.length ? rows.length + (people ? ' artists' : ' songs') + (artist == null ? '' : ' by ' + artist) : '';
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
  $('liblist').innerHTML = rows.length ? '' : `<p class="none">${!songs.length ? 'No songs yet. Press Get my songs to copy the list from Apple Music on this iPad.' : people && !q ? 'The artists did not arrive with the songs. Press Update songs.' : 'No match. Try fewer letters.'}</p>`;
  shown = 0; $('liblist').scrollTop = 0; more();
}
function more(){
  const people = view === 'artists' && artist == null, part = rows.slice(shown, shown + 120);
  if (!part.length) return;
  $('liblist').insertAdjacentHTML('beforeend', part.map((x, i) => people
    ? `<button class="song" data-artist="${shown + i}"><b dir="auto">${esc(x[0])}</b><span>${x[1]} ${x[1] === 1 ? 'song' : 'songs'}</span></button>`
    : `<a class="song" data-song="${shown + i}" href="${esc(run('JSDeck Song', x.s[0]))}"><b dir="auto">${esc(x.s[0])}</b><span dir="auto">${esc([x.s[1], x.s[2]].filter(Boolean).join(', '))}</span></a>`).join(''));
  shown += part.length;
}
function setup(){ if (!$('lib').open) $('lib').showModal(); $('setup').hidden = false; $('liblist').hidden = true; $('libbar').hidden = true; $('libq').disabled = true; $('libback').hidden = true; }
function openLibrary(){ if (!$('lib').open) $('lib').showModal(); $('liblist').focus({ preventScroll: true }); list(); loadLibrary(); }
$('music').addEventListener('click', e => { if (e.target.closest('[data-run]') && !ready){ e.preventDefault(); setup(); } });
$('libopen').onclick = () => ready ? openLibrary() : setup();
$('libclose').onclick = () => $('lib').close();
$('libhelp').onclick = setup;
$('setupdone').onclick = () => { ready = true; keep('music', '1'); openLibrary(); };
$('libback').onclick = () => { artist = null; $('libq').value = ''; list(); };
$('libq').oninput = list;
document.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => { view = b.dataset.view; artist = null; list(); }; });
$('liblist').addEventListener('scroll', e => { const l = e.target; if (l.scrollTop + l.clientHeight > l.scrollHeight - 600) more(); });
$('liblist').addEventListener('click', e => {
  const b = e.target.closest('.song'); if (!b) return;
  if (b.dataset.artist){ artist = rows[b.dataset.artist][0]; $('libq').value = ''; list(); }
  else { const s = rows[b.dataset.song].s; picked(s); keep('picked', JSON.stringify(s)); }
});
// The list arrives while Shortcuts is in front, when this page may be asleep
document.addEventListener('visibilitychange', () => { if (!document.hidden && es) loadLibrary(); });

/* ---------- connection ---------- */
let es = null, lastAt = 0;
function online(on){ $('lamp').classList.toggle('on', on); $('app').classList.toggle('stale', !on); if (!on) $('where').textContent = 'No connection to the laptop. Trying again.'; }
function connect(){
  $('gate').hidden = true; $('app').hidden = false; clock();
  if (es) es.close();
  loadLibrary(); lastAt = Date.now(); es = new EventSource('/api/live');
  es.addEventListener('keys', e => drawKeys(JSON.parse(e.data)));
  es.addEventListener('stats', e => show(JSON.parse(e.data)));
  es.addEventListener('music', e => { const m = JSON.parse(e.data); if (m.error) toast(m.error); else { toast(m.count + ' songs added.'); loadLibrary(); } });
  es.addEventListener('revoked', () => gate('This device is no longer paired'));
  es.onerror = () => online(false);
}
// Safari can leave a dead stream after sleep: start a new one when readings stop
async function recheck(){
  if (!es || document.hidden || Date.now() - lastAt < 5000) return;
  online(false); lastAt = Date.now();
  try{ const me = await (await fetch('/api/me')).json(); if (me.paired) connect(); else gate('This device is no longer paired'); }catch(e){}
}
setInterval(recheck, 2000); document.addEventListener('visibilitychange', recheck);
function gate(title, err){
  if (es){ es.close(); es = null; }
  if ($('lib').open) $('lib').close();
  $('app').hidden = true; $('gate').hidden = false; $('gtitle').textContent = title || 'Pair this device'; $('gerr').textContent = err || '';
  return new Promise(() => {});
}
async function pair(data){ await post('/api/pair', data); history.replaceState(null, '', '/'); connect(); }
$('gform').onsubmit = async e => {
  e.preventDefault(); const code = $('gcode').value.replace(/\D/g, '');
  if (code.length !== 6){ $('gerr').textContent = 'The code has 6 digits.'; return; }
  try{ $('gerr').textContent = ''; await pair({ code }); $('gcode').value = ''; }catch(err){ $('gerr').textContent = err.message; }
};
(async () => {
  setTheme(theme);
  const token = (/^#pair=([a-f0-9]{32})$/.exec(location.hash) || [])[1];
  try{
    const me = await (await fetch('/api/me')).json();
    if (me.error) return gate('Not on the same Wi-Fi', me.error);
    if (me.paired && !token) return connect();
    if (token) return await pair({ token });
    gate('Pair with ' + me.laptop);
  }catch(e){ gate('Pair this device', e.message); }
})();
