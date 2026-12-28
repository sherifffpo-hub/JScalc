/* JSDeck: runs on the laptop. The iPad opens the page, presses keys that open apps
   on the laptop, and watches the laptop's readings. No npm packages needed. */
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { spawn } = require('child_process');
const net = require('./net'), music = require('./music');

const DEMO = process.argv.includes('--demo');
const NO_OPEN = process.argv.includes('--no-open');
const PORT = Number(process.env.DECK_PORT) || 8787;
const WIN = process.platform === 'win32';
const STATE = process.env.DECK_STATE || path.join(__dirname, '.state.json');
const SONGS = process.env.DECK_STATE ? STATE + '.music' : path.join(__dirname, '.music.json');
const PUB = path.join(__dirname, 'public');
const PAIR_MS = 10 * 60e3, MAX_TRIES = 5;
const log = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);

let apps;
try{ apps = JSON.parse(fs.readFileSync(path.join(__dirname, 'apps.json'), 'utf8').replace(/^\uFEFF/, '')); }
catch(e){ console.error('apps.json could not be read: ' + e.message); process.exit(1); }

/* ---------- the one paired device ---------- */
let device = null;   // {hash, name, at}
try{ device = JSON.parse(fs.readFileSync(STATE, 'utf8')).device || null; }catch(e){}
const save = () => fs.writeFileSync(STATE, JSON.stringify({ device }), { mode: 0o600 });
const sha = s => crypto.createHash('sha256').update(s).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
let offer = null;    // {token, code, exp, tries}: exists only while the laptop is waiting for a device
function newOffer(){
  offer = { token: crypto.randomBytes(16).toString('hex'), code: String(crypto.randomInt(0, 1e6)).padStart(6, '0'), exp: Date.now() + PAIR_MS, tries: 0 };
}
const liveOffer = () => offer && offer.exp > Date.now() && offer.tries < MAX_TRIES ? offer : null;
if (!device) newOffer();
const cookie = req => (/(?:^|;\s*)deck=([a-f0-9]{64})/.exec(req.headers.cookie || '') || [])[1];
const isDevice = req => { const c = cookie(req); return !!(c && device && same(sha(c).toString('hex'), device.hash)); };
function deviceName(ua = ''){
  if (/iPad/.test(ua)) return 'iPad';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android phone' : 'Android tablet';
  if (/Macintosh/.test(ua)) return 'iPad or Mac';   // Safari on iPad reports itself as a Mac
  if (/Windows/.test(ua)) return 'Windows PC';
  return 'Device';
}

/* ---------- the iPad's song list ---------- */
let library = null, ticket = null;   // ticket {key, exp}: lets the iPad's Shortcut send the list once, without the cookie
try{ library = JSON.parse(fs.readFileSync(SONGS, 'utf8')); }catch(e){}
if (DEMO && !library) library = require('./demo').library();
function newTicket(){ if (!ticket || ticket.exp - Date.now() < 20 * 60e3) ticket = { key: crypto.randomBytes(16).toString('hex'), exp: Date.now() + 30 * 60e3 }; return ticket.key; }

/* ---------- Windows helpers (two small PowerShell processes) ---------- */
let launcher = null, sampler = null, extra = {}, keyState = {}, seq = 0, keysReady = !WIN;
const waiting = new Map();
function ps(script, args = []){
  return spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'windows', script), ...args],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
}
function lines(stream, fn){
  let buf = ''; stream.setEncoding('utf8');
  stream.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0){ const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l[0] === '{'){ let o; try{ o = JSON.parse(l); }catch(e){ continue; } fn(o); } } });
}
function startLauncher(){
  const p = launcher = ps('launcher.ps1');
  lines(p.stdout, o => { const w = waiting.get(o.id); if (w){ waiting.delete(o.id); w(o); } });
  p.stderr.on('data', d => log('launcher:', String(d).trim()));
  p.stdin.on('error', () => {});
  p.on('error', e => log('launcher could not start:', e.message));
  p.on('close', () => { if (launcher === p){ launcher = null; for (const w of waiting.values()) w({ ok: false, error: 'The launcher stopped. Try again.' }); waiting.clear(); setTimeout(startLauncher, 3000); } });
  resolveKeys();
}
function ask(msg, ms = 15000){
  return new Promise(done => {
    if (!launcher) return done({ ok: false, error: 'The launcher is starting. Try again in a moment.' });
    const id = ++seq, t = setTimeout(() => { waiting.delete(id); done({ ok: false, error: 'Windows did not answer in time.' }); }, ms);
    waiting.set(id, o => { clearTimeout(t); done(o); });
    launcher.stdin.write(JSON.stringify({ ...msg, id }) + '\n');
  });
}
async function resolveKeys(){
  const r = await ask({ cmd: 'resolve', apps: apps.map(a => ({ id: a.id, names: a.names || [], uri: a.uri || '', run: a.run || '' })) }, 40000);
  if (r.ok){ keyState = r.found || {}; keysReady = true; push('keys', keyList()); }
}
const keyList = () => ({ ready: keysReady || DEMO, keys: apps.map(a => ({ id: a.id, label: a.label, icon: a.icon, process: a.process || [], installed: DEMO || !!keyState[a.id] })) });
async function openApp(a){
  if (DEMO){ await new Promise(r => setTimeout(r, 250)); return { ok: true, action: 'opened' }; }
  if (!WIN) return { ok: false, error: 'Opening apps works only when the server runs on Windows.' };
  if (!keyState[a.id]) await resolveKeys();       // it may have been installed since the server started
  if (!keyState[a.id]) return { ok: false, error: a.label + ' was not found on this laptop.' };
  return ask({ cmd: 'open', target: keyState[a.id], process: a.process || [] });
}

/* ---------- readings: Node reads CPU and memory, PowerShell reads the rest ---------- */
let prev = os.cpus();
function base(){
  const now = os.cpus();
  const cores = now.map((c, i) => {
    const a = c.times, b = (prev[i] || c).times, idle = a.idle - b.idle;
    const all = Object.keys(a).reduce((s, k) => s + a[k] - b[k], 0);
    return all > 0 ? Math.max(0, Math.min(100, Math.round(100 * (1 - idle / all)))) : 0;
  });
  prev = now;
  return { at: Date.now(), host: os.hostname(), uptime: Math.round(os.uptime()),
    cpu: { name: (now[0] || {}).model || '', load: cores.length ? Math.round(cores.reduce((s, x) => s + x, 0) / cores.length) : 0, cores },
    mem: { total: os.totalmem(), used: os.totalmem() - os.freemem() } };
}
function snapshot(){ return DEMO ? require('./demo')() : { ...base(), more: extra }; }
function startSampler(){
  if (!WIN || DEMO || sampler) return;
  const p = sampler = ps('sampler.ps1', ['-ParentId', String(process.pid)]);
  lines(p.stdout, o => { extra = { ...extra, ...o }; });
  p.stderr.on('data', d => log('sampler:', String(d).trim()));
  p.stdin.on('error', () => {});
  p.on('error', e => log('sampler could not start:', e.message));
  p.on('close', () => { if (sampler === p){ sampler = null; if (streams.size) setTimeout(startSampler, 3000); } });
}
function stopSampler(){ const p = sampler; sampler = null; extra = {}; if (p) p.kill(); }

/* ---------- live stream to the device ---------- */
const streams = new Set();
let ticker = null, idle = null;
const send = (res, ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
const push = (ev, data) => { for (const s of streams) send(s, ev, data); };
function live(req, res){
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
  streams.add(res); clearTimeout(idle); prev = os.cpus(); startSampler();
  send(res, 'keys', keyList());
  if (!ticker) ticker = setInterval(() => push('stats', snapshot()), 1000);
  res.on('error', () => {});
  req.on('close', () => { streams.delete(res); if (!streams.size){ clearInterval(ticker); ticker = null; clearTimeout(idle); idle = setTimeout(stopSampler, 20000); } });
}
function dropStreams(){ for (const s of streams){ send(s, 'revoked', {}); s.end(); } }

/* ---------- http ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const FILES = new Set(['app.js', 'host.js', 'deck.css', 'qrcode.js', 'icon.png', 'app.webmanifest', ...fs.readdirSync(path.join(PUB, 'fonts')).filter(f => f.endsWith('.woff2')).map(f => 'fonts/' + f)]);
function file(res, name){
  fs.readFile(path.join(PUB, name), (e, b) => { if (e) return json(res, 404, { error: 'Not found' }); res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)], 'Cache-Control': name.startsWith('fonts/') ? 'max-age=31536000' : 'no-cache' }); res.end(b); });
}
function json(res, code, o, head = {}){ res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...head }); res.end(JSON.stringify(o)); }
function body(req, max = 2048){
  return new Promise((ok, no) => { let s = ''; req.setEncoding('utf8'); req.on('data', d => { s += d; if (s.length > max){ no(new Error('too long')); req.destroy(); } }); req.on('end', () => { try{ const o = JSON.parse(s || '{}'); ok(o && typeof o === 'object' ? o : {}); }catch(e){ no(e); } }); req.on('error', no); });
}
const hostInfo = () => {
  const o = liveOffer(), list = net.addresses();
  return { demo: DEMO, windows: WIN, port: PORT, addresses: list, device: device && { name: device.name, at: device.at, online: streams.size > 0 },
    offer: o && { token: o.token, code: o.code, left: Math.max(0, Math.round((o.exp - Date.now()) / 1000)) }, locked: !!(offer && offer.tries >= MAX_TRIES), ...keyList() };
};

async function handle(req, res){
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  const remote = net.clean(req.socket.remoteAddress), local = net.clean(req.socket.localAddress), loop = net.isLoopback(remote);
  // Only the laptop itself and devices on the same network as the card they came in through
  if (!loop && !net.sameNetwork(remote, local)) return json(res, 403, { error: 'This device is not on the same Wi-Fi as the laptop.' });
  // The address typed must be this machine's own: stops other websites from reaching the server through DNS tricks
  const host = String(req.headers.host || '');
  if (!(loop ? ['127.0.0.1', 'localhost'] : [local]).some(h => host === h + ':' + PORT || (PORT === 80 && host === h))) return json(res, 403, { error: 'Unknown address.' });
  const url = new URL(req.url, 'http://x'), p = url.pathname, name = p.slice(1);

  if (req.method === 'GET'){
    if (p === '/') return file(res, loop ? 'host.html' : 'index.html');
    if (FILES.has(name)) return file(res, name);
    if (p === '/api/host' && loop) return json(res, 200, hostInfo());
    if (p === '/api/me' && !loop) return json(res, 200, { paired: isDevice(req), open: !!liveOffer(), laptop: os.hostname() });
    if (p === '/api/live' && !loop) return isDevice(req) ? live(req, res) : json(res, 401, { error: 'This device is not paired.' });
    if (p === '/api/music' && !loop) return isDevice(req) ? json(res, 200, { ...(library || { songs: [], at: 0 }), ticket: newTicket() }) : json(res, 401, { error: 'This device is not paired.' });
    return json(res, 404, { error: 'Not found' });
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Not allowed' });
  if (!/^application\/json/.test(req.headers['content-type'] || '') || (req.headers.origin && req.headers.origin !== 'http://' + host)) return json(res, 403, { error: 'Not allowed' });
  const sending = p === '/api/music/import' && !loop;
  if (sending && !(device && ticket && ticket.exp > Date.now() && same(url.searchParams.get('t') || '', ticket.key))) return json(res, 403, { error: 'This link has ended. Press Get my songs in JSDeck again.' });
  let b; try{ b = await body(req, sending ? 8e6 : 2048); }catch(e){ return res.destroyed ? undefined : json(res, 400, { error: 'Bad request' }); }

  if (loop){
    if (p === '/api/host/pair'){ newOffer(); return json(res, 200, hostInfo()); }
    if (p === '/api/host/forget'){ device = null; library = null; ticket = null; fs.rmSync(SONGS, { force: true }); save(); dropStreams(); newOffer(); log('Device removed'); return json(res, 200, hostInfo()); }
    return json(res, 404, { error: 'Not found' });
  }
  if (sending){
    const got = music.parse(b);
    if (!got.songs.length){ push('music', { error: 'The Shortcut sent no songs. Check the Title field in JSDeck Library.' }); return json(res, 400, { error: 'No songs were received.' }); }
    ticket = null; library = { ...got, at: Date.now() };
    if (!DEMO) fs.writeFileSync(SONGS, JSON.stringify(library), { mode: 0o600 });
    log('Song list received: ' + got.songs.length); push('music', { count: got.songs.length });
    return json(res, 200, { ok: true, songs: got.songs.length });
  }
  if (p === '/api/pair'){
    const o = liveOffer();
    if (!o) return json(res, 403, { error: 'Pairing is closed. On the laptop press "Pair a device", then try again.' });
    const ok = (typeof b.token === 'string' && same(b.token, o.token)) || (typeof b.code === 'string' && same(b.code, o.code));
    if (!ok){ o.tries++; return json(res, 403, { error: o.tries >= MAX_TRIES ? 'Too many wrong codes. On the laptop press "Pair a device" for a new one.' : 'That code does not match the one on the laptop.' }); }
    offer = null; ticket = null;                   // one link, one device
    const key = crypto.randomBytes(32).toString('hex');
    device = { hash: sha(key).toString('hex'), name: deviceName(req.headers['user-agent']), at: Date.now() };
    save(); dropStreams(); log('Paired with ' + device.name + ' at ' + remote);
    return json(res, 200, { ok: true }, { 'Set-Cookie': `deck=${key}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000` });
  }
  if (p === '/api/open'){
    if (!isDevice(req)) return json(res, 401, { error: 'This device is not paired.' });
    const a = apps.find(x => x.id === b.id);
    if (!a) return json(res, 404, { error: 'No such key.' });
    const r = await openApp(a);
    log(a.label + ': ' + (r.ok ? r.action : r.error));
    return json(res, r.ok ? 200 : 500, r.ok ? { ok: true, action: r.action } : { error: r.error || 'Could not open ' + a.label });
  }
  json(res, 404, { error: 'Not found' });
}

const server = http.createServer((req, res) => handle(req, res).catch(e => { log('error:', e.message); if (!res.headersSent) json(res, 500, { error: 'Something went wrong on the laptop.' }); }));
const panel = `http://127.0.0.1:${PORT}/`;
const showPanel = () => { if (WIN && !NO_OPEN) spawn('explorer.exe', [panel], { stdio: 'ignore' }).on('error', () => {}); };
server.on('error', e => {
  if (e.code === 'EADDRINUSE'){ console.log('JSDeck is already running (or port ' + PORT + ' is in use). Opening ' + panel); showPanel(); setTimeout(() => process.exit(1), 1500); }
  else { console.error(e.message); process.exit(1); }
});
server.listen(PORT, '0.0.0.0', () => {
  if (WIN && !DEMO) startLauncher();
  console.log('\n  JSDeck is running' + (DEMO ? ' (demo: made-up readings, keys open nothing)' : '') + '\n  Pairing page on this laptop: ' + panel);
  for (const a of net.addresses()) console.log('  Address for the iPad:        http://' + a.address + ':' + PORT + '/   (' + a.name + ')');
  console.log('\n  Keep this window open. Close it to stop.\n');
  showPanel();
});
function bye(){ stopSampler(); const l = launcher; launcher = null; if (l) l.kill(); process.exit(0); }
process.on('SIGINT', bye); process.on('SIGTERM', bye); process.on('SIGHUP', bye);
