/* JScalc Lab Web Worker: runs MATLAB code off the page so long loops never freeze the screen
   (the Stop button ends the worker). */
'use strict';
const V = (self.location && self.location.search) || '';
importScripts('ml.js' + V, 'ml-num.js' + V, 'ml-more.js' + V, 'ml-plot.js' + V, '../vendor/nerdamer.min.js', 'ml-sym.js' + V, 'ml-ode.js' + V, 'ml-ctrl.js' + V, 'ml-host.js' + V);
const host = self.EC.mlHost(m => self.postMessage(m), {
  // pause(n) in an animation loop: send what is ready, then wait (capped, the worker owns no screen)
  sleep: s => { const end = Date.now() + Math.min(Math.max(0, s), 5) * 1000; while (Date.now() < end){ /* wait */ } },
});
self.onmessage = e => host.handle(e.data);
self.postMessage({type: 'ready', names: host.names(), help: self.EC.ml.HELP});
