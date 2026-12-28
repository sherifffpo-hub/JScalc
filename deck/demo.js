/* Made-up readings for --demo, in the same shape the laptop sends. */
'use strict';
const t0 = Date.now(), GB = 1024 ** 3;
const w = (p, a, b, k = 0) => { const t = (Date.now() - t0) / 1000; return a + (b - a) * (.5 + .3 * Math.sin(t / p + k) + .2 * Math.sin(t / p * 2.7 + k * 3)); };
module.exports = () => {
  const cores = Array.from({ length: 16 }, (_, i) => Math.round(Math.max(1, Math.min(100, w(5 + i % 5, 4, 70 - (i % 4) * 12, i)))));
  return { at: Date.now(), demo: true, host: 'DEMO-LAPTOP', uptime: 18240 + Math.round((Date.now() - t0) / 1000),
    cpu: { name: 'Demo processor, 16 threads', load: Math.round(cores.reduce((a, b) => a + b) / 16), cores },
    mem: { total: 16 * GB, used: w(30, 8.4, 11.2) * GB },
    more: { cpuMhz: Math.round(w(6, 1900, 4200)), temp: Math.round(w(20, 48, 71)),
      gpus: [{ name: 'Demo graphics', load: Math.round(w(9, 3, 46)), temp: Math.round(w(25, 44, 62)), memUsed: 1.3 * GB, memTotal: 6 * GB, watts: 18.4 }],
      battery: { percent: 76, plugged: false, charging: false, minutes: 214, watts: -w(8, 9, 19), volts: 15.42, health: 91, cycles: 138 },
      net: { name: 'Wi-Fi', ssid: 'Demo Wi-Fi', signal: 84, mbps: 866, down: w(4, 2e4, 5.6e6), up: w(5, 1e4, 9e5, 2) },
      drives: [{ name: 'C:', label: 'Windows', size: 476 * GB, free: 143 * GB }, { name: 'D:', label: 'Study', size: 465 * GB, free: 288 * GB }],
      disk: { read: w(4, 0, 4e7), write: w(6, 0, 2e7, 1), busy: Math.round(w(5, 1, 32)) }, disks: [{ name: 'Demo SSD', type: 'SSD', health: 'Healthy' }],
      procs: [{ n: 'msedge', c: 6.2, m: 1.9 * GB }, { n: 'devenv', c: 4.1, m: 1.2 * GB }, { n: 'claude', c: 1.8, m: .7 * GB }, { n: 'WhatsApp', c: .4, m: .5 * GB }, { n: 'Telegram', c: .2, m: .2 * GB }],
      procCount: 263, open: ['msedge', 'claude', 'explorer'], brightness: 65,
      machine: { maker: 'Demo', model: 'Laptop', os: 'Windows 11', build: '26100', cpu: 'Demo processor', cores: 8, threads: 16, screen: '1920 x 1080, 144 Hz' } } };
};
module.exports.library = () => ({ at: Date.now(), artists: true, songs: Array.from({ length: 640 }, (_, i) => ['Demo song ' + (i + 1), 'Demo artist ' + (i % 23 + 1), 'Demo album ' + (i % 61 + 1)]) });
