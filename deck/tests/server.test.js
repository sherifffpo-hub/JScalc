const test = require('node:test'), assert = require('node:assert'), http = require('http'), os = require('os'), path = require('path'), fs = require('fs');
const { spawn } = require('child_process');
const net = require('../net');
const PORT = 18787, STATE = path.join(os.tmpdir(), 'jsdeck-test-' + process.pid + '.json');
const card = (address, netmask = '255.255.255.0') => [{ address, netmask, family: 'IPv4', internal: false }];

test('same network check', () => {
  const ifs = { 'Wi-Fi': card('192.168.1.20'), 'vEthernet (WSL)': card('172.20.0.1', '255.255.240.0') };
  assert.equal(net.sameNetwork('192.168.1.77', '192.168.1.20', ifs), true);
  assert.equal(net.sameNetwork('192.168.2.77', '192.168.1.20', ifs), false);
  assert.equal(net.sameNetwork('8.8.8.8', '192.168.1.20', ifs), false);
  assert.equal(net.sameNetwork('192.168.1.77', '10.0.0.1', ifs), false);
});
test('the iPad gets the Wi-Fi address, not a virtual one', () => {
  const l = net.addresses({ 'vEthernet (WSL)': card('172.20.0.1'), 'VMware Network Adapter VMnet8': card('192.168.80.1'), Ethernet: card('10.0.0.4'), 'Wi-Fi': card('192.168.1.20'), 'Ethernet 3': card('169.254.3.4') });
  assert.deepEqual(l.map(x => x.address), ['192.168.1.20', '10.0.0.4']);
});

test('song columns that do not line up are left out, not mismatched', () => {
  const m = require('../music').parse({ title: 'One\r\nTwo\r\n', artist: 'Only one', album: ['X', 'Y'] });
  assert.deepEqual(m, { songs: [['One', '', 'X'], ['Two', '', 'Y']], artists: false });
});
const lan = (Object.values(os.networkInterfaces()).flat().find(x => x.family === 'IPv4' && !x.internal) || {}).address;
function call(host, method, p, { body, cookie, headers = {} } = {}){
  return new Promise((ok, no) => {
    const r = http.request({ host, port: PORT, method, path: p, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers } }, res => {
      if (/event-stream/.test(res.headers['content-type'])) return ok({ status: res.statusCode, res });
      let s = ''; res.on('data', d => { s += d; }); res.on('end', () => { let j; try{ j = JSON.parse(s); }catch(e){} ok({ status: res.statusCode, json: j, text: s, cookie: (res.headers['set-cookie'] || [''])[0].split(';')[0] }); });
    });
    r.on('error', no); r.end(body && JSON.stringify(body));
  });
}
const PC = '127.0.0.1';
test('pairing: one link, one device', { skip: !lan && 'no network card' }, async t => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js'), '--demo', '--no-open'], { env: { ...process.env, DECK_PORT: PORT, DECK_STATE: STATE } });
  t.after(() => { srv.kill(); fs.rmSync(STATE, { force: true }); });
  await new Promise(r => srv.stdout.once('data', r));
  const offer = async () => (await call(PC, 'POST', '/api/host/pair', { body: {} })).json.offer;

  // the laptop page and its codes are not visible from the network
  assert.match((await call(PC, 'GET', '/')).text, /on this laptop/);
  assert.equal((await call(lan, 'GET', '/api/host')).status, 404);
  assert.equal((await call(lan, 'POST', '/api/host/pair', { body: {} })).status, 404);
  // nothing works before pairing
  assert.equal((await call(lan, 'POST', '/api/open', { body: { id: 'edge' } })).status, 401);
  assert.equal((await call(lan, 'GET', '/api/live')).status, 401);
  // other websites: wrong Host, wrong Origin, form posts
  assert.equal((await call(PC, 'GET', '/api/host', { headers: { Host: 'evil.example:' + PORT } })).status, 403);
  assert.equal((await call(PC, 'POST', '/api/host/forget', { body: {}, headers: { Origin: 'http://evil.example' } })).status, 403);
  assert.equal((await call(PC, 'POST', '/api/host/forget', { headers: { 'Content-Type': 'text/plain' } })).status, 403);
  // files outside public/ are not served
  for (const p of ['/server.js', '/../server.js', '/..%2fserver.js', '/.state.json', '/fonts/../../server.js']) assert.equal((await call(lan, 'GET', p)).status, 404, p);

  const o = (await call(PC, 'GET', '/api/host')).json.offer;
  const a = await call(lan, 'POST', '/api/pair', { body: { token: o.token } });
  assert.equal(a.status, 200);
  assert.equal((await call(lan, 'POST', '/api/open', { body: { id: 'edge' }, cookie: a.cookie })).status, 200);
  assert.equal((await call(lan, 'POST', '/api/open', { body: { id: 'calc.exe' }, cookie: a.cookie })).status, 404);
  assert.ok(!fs.readFileSync(STATE, 'utf8').includes(a.cookie.slice(5)), 'the key itself is not stored');
  // the same link and code are dead for a second device
  assert.equal((await call(lan, 'POST', '/api/pair', { body: { token: o.token } })).status, 403);
  assert.equal((await call(lan, 'POST', '/api/pair', { body: { code: o.code } })).status, 403);

  // the song list: only with the ticket the paired page got, once
  assert.equal((await call(lan, 'GET', '/api/music')).status, 401);
  const list = { title: 'Ya Rayah\nأغنية\nYa Rayah', artist: 'A\nب\nA', album: 'x' };
  assert.equal((await call(lan, 'POST', '/api/music/import?t=no', { body: list })).status, 403);
  const tk = (await call(lan, 'GET', '/api/music', { cookie: a.cookie })).json.ticket;
  assert.equal((await call(lan, 'POST', '/api/music/import?t=' + tk, { body: { title: '' } })).status, 400);
  assert.equal((await call(lan, 'POST', '/api/music/import?t=' + tk, { body: list })).json.songs, 2);
  assert.equal((await call(lan, 'POST', '/api/music/import?t=' + tk, { body: list })).status, 403);
  assert.deepEqual((await call(lan, 'GET', '/api/music', { cookie: a.cookie })).json.songs, [['Ya Rayah', 'A', ''], ['أغنية', 'ب', '']]);

  // live readings arrive; pairing another device ends the first one
  const live = await call(lan, 'GET', '/api/live', { cookie: a.cookie });
  let buf = ''; live.res.setEncoding('utf8'); live.res.on('data', d => { buf += d; });
  await new Promise(r => setTimeout(r, 1300));
  assert.match(buf, /event: keys/); assert.match(buf, /event: stats/);
  const b = await call(lan, 'POST', '/api/pair', { body: { code: (await offer()).code } });
  assert.equal(b.status, 200);
  await new Promise(r => setTimeout(r, 100));
  assert.match(buf, /event: revoked/);
  assert.equal((await call(lan, 'GET', '/api/me', { cookie: a.cookie })).json.paired, false);
  assert.equal((await call(lan, 'GET', '/api/me', { cookie: b.cookie })).json.paired, true);

  // guessing the code locks after 5 tries, even for the right code
  const c = await offer(), wrong = c.code === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await call(lan, 'POST', '/api/pair', { body: { code: wrong } })).status, 403);
  assert.equal((await call(lan, 'POST', '/api/pair', { body: { code: c.code } })).status, 403);
  assert.equal((await call(lan, 'GET', '/api/me', { cookie: b.cookie })).json.paired, true);
});
