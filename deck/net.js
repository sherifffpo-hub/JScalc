/* Which network a request came from, and which address to give the iPad. */
'use strict';
const os = require('os');
const VIRTUAL = /vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|loopback|tailscale|zerotier|wireguard|vpn|tap-|tun\d|bluetooth|^br-|^veth/i;
const clean = a => String(a || '').replace(/^::ffff:/, '');
const isLoopback = a => a === '::1' || /^127\./.test(a);
const num = a => a.split('.').reduce((n, x) => n * 256 + Number(x), 0);
const v4 = ifs => Object.entries(ifs).flatMap(([name, l]) => (l || []).filter(x => !x.internal && (x.family === 'IPv4' || x.family === 4)).map(x => ({ name, address: x.address, netmask: x.netmask })));
function sameNetwork(remote, local, ifs = os.networkInterfaces()){
  const me = v4(ifs).find(x => x.address === local);
  if (!me || !/^\d+\.\d+\.\d+\.\d+$/.test(remote)) return false;
  const m = num(me.netmask), and = (a, b) => (a & b) >>> 0;
  return and(num(remote), m) === and(num(local), m);
}
// Wi-Fi first, then other real cards; virtual cards and 169.254 (no network) are left out
function addresses(ifs = os.networkInterfaces()){
  const rank = n => /wi-?fi|wlan|wireless/i.test(n) ? 0 : /ethernet|^e(th|n)/i.test(n) ? 1 : 2;
  return v4(ifs).filter(x => !VIRTUAL.test(x.name) && !/^169\.254\./.test(x.address)).sort((a, b) => rank(a.name) - rank(b.name)).map(({ name, address }) => ({ name, address }));
}
module.exports = { clean, isLoopback, sameNetwork, addresses };
