const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
let drawn = '';
function show(h){
  const a = h.addresses[0], base = a && `http://${a.address}:${h.port}/`, on = !!(h.offer && a);
  const link = on ? base + '#pair=' + h.offer.token : '';
  if (drawn !== link || !drawn){
    drawn = link; $('qr').className = on ? 'qr' : 'qr off';
    if (on){ const q = qrcode(0, 'M'); q.addData(link); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
    else $('qr').textContent = !a ? 'This laptop is not connected to a network. Connect to the Wi-Fi the iPad uses.' : h.device ? 'The pairing link is closed. No other device can use it.' : 'The pairing link has ended.';
  }
  $('manual').hidden = !on; if (on){ $('addr').textContent = base; $('code').textContent = h.offer.code; }
  const d = h.device;
  $('title').textContent = on ? 'Pair your iPad' : d ? 'Paired with ' + d.name : 'Pairing is closed';
  $('text').textContent = on ? 'Scan with the iPad camera. The first device to open the link is paired, and the link then stops working. It ends in ' + Math.max(1, Math.round(h.offer.left / 60)) + ' min.' + (d ? ' ' + d.name + ' stays paired until then.' : '')
    : d ? (d.online ? 'It is connected now.' : 'It is not connected right now. Open ' + (base || 'the page') + ' on it.') + ' Pairing another device replaces it.'
    : h.locked ? 'There were too many wrong codes. Press Pair a device for a new one.' : 'Press Pair a device to get a new link.';
  $('pair').textContent = on ? 'New code' : 'Pair a device'; $('forget').hidden = !d;
  $('keys').innerHTML = h.keys.map(k => `<div><span>${esc(k.label)}</span><span></span><span>${k.installed ? 'Ready' : !h.windows ? 'Needs Windows' : h.ready ? 'Not found' : 'Checking'}</span></div>`).join('');
  $('others').textContent = h.addresses.length > 1 ? 'Try another address of this laptop: ' + h.addresses.slice(1).map(x => `http://${x.address}:${h.port}/ (${x.name})`).join(', ') : '';
  $('others').hidden = h.addresses.length < 2;
}
const call = async (url, post) => show(await (await fetch(url, post ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' } : {})).json());
$('pair').onclick = () => call('/api/host/pair', true);
$('forget').onclick = () => call('/api/host/forget', true);
const tick = () => call('/api/host').catch(() => { drawn = ''; $('qr').className = 'qr off'; $('qr').textContent = 'JSDeck is not running. Open start.bat again.'; $('manual').hidden = true; });
tick(); setInterval(tick, 1500);
