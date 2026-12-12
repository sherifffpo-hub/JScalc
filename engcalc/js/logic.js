/* Boolean minimisation (Quine–McCluskey + exact cover for small sets). */
(function(){
'use strict';
const L = EC.logic = {};
// implicant: {v: value bits, m: mask of don't-care bits}
L.minimize = (n, ones, dcs = []) => {
  const on = new Set(ones), all = [...new Set([...ones, ...dcs])];
  if (!on.size) return [];
  if (all.length === (1 << n)) return [{v: 0, m: (1 << n) - 1}];
  let cur = new Map(); all.forEach(x => cur.set(x + ':0', {v: x, m: 0, used: false}));
  const primes = [];
  while (cur.size){
    const next = new Map(), arr = [...cur.values()];
    for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++){
      const a = arr[i], b = arr[j];
      if (a.m !== b.m) continue;
      const d = a.v ^ b.v; if (d & (d - 1)) continue;
      a.used = b.used = true;
      const v = a.v & ~d, m = a.m | d, k = v + ':' + m;
      if (!next.has(k)) next.set(k, {v, m, used: false});
    }
    arr.forEach(x => { if (!x.used) primes.push({v: x.v, m: x.m}); });
    cur = next;
  }
  const covers = (p, x) => ((x & ~p.m) === p.v);
  const need = [...on];
  // essentials
  const chosen = [], left = new Set(need);
  for (const x of need){
    const c = primes.filter(p => covers(p, x));
    if (c.length === 1 && !chosen.includes(c[0])) chosen.push(c[0]);
  }
  chosen.forEach(p => need.forEach(x => { if (covers(p, x)) left.delete(x); }));
  if (left.size){
    const cand = primes.filter(p => !chosen.includes(p) && [...left].some(x => covers(p, x)));
    const lits = p => n - popcount(p.m);
    let best = null;
    if (cand.length <= 18){
      // exact: smallest subset, then fewest literals
      for (let k = 1; k <= cand.length && !best; k++){
        combos(cand.length, k, idx => {
          const set = idx.map(i => cand[i]);
          if ([...left].every(x => set.some(p => covers(p, x)))){
            const cost = set.reduce((s, p) => s + lits(p), 0);
            if (!best || cost < best.cost) best = {set, cost};
          }
        });
      }
    }
    if (!best){ // greedy fallback
      const set = [], rem = new Set(left);
      while (rem.size){
        let bp = null, bc = -1;
        for (const p of cand){ const c = [...rem].filter(x => covers(p, x)).length; if (c > bc || (c === bc && bp && lits(p) < lits(bp))){ bc = c; bp = p; } }
        set.push(bp); [...rem].forEach(x => { if (covers(bp, x)) rem.delete(x); });
      }
      best = {set};
    }
    chosen.push(...best.set);
  }
  return chosen;
};
function popcount(x){ let c = 0; while (x){ x &= x - 1; c++; } return c; }
function combos(n, k, cb){ const idx = []; (function rec(s){ if (idx.length === k){ cb(idx.slice()); return; } for (let i = s; i < n; i++){ idx.push(i); rec(i + 1); idx.pop(); } })(0); }
L.covers = (p, x) => ((x & ~p.m) === p.v);
// variable i (0 = most significant) -> bit n-1-i
L.term = (p, names, sep = names.some(x => x.length > 1) ? '·' : '') => {
  const n = names.length, t = [];
  for (let i = 0; i < n; i++){ const bit = 1 << (n - 1 - i); if (p.m & bit) continue; t.push(names[i] + ((p.v & bit) ? '' : '\u2032')); }
  return t.join(sep) || '1';
};
L.sop = (n, ones, dcs, names) => {
  const ps = L.minimize(n, ones, dcs);
  if (!ps.length) return {expr: '0', primes: []};
  return {expr: ps.map(p => L.term(p, names)).join(' + '), primes: ps};
};
L.pos = (n, ones, dcs, names) => { // product of sums from zeros
  const zeros = []; for (let x = 0; x < (1 << n); x++) if (!ones.includes(x) && !dcs.includes(x)) zeros.push(x);
  const ps = L.minimize(n, zeros, dcs);
  if (!ps.length) return '1';
  return ps.map(p => { const t = []; for (let i = 0; i < n; i++){ const bit = 1 << (n - 1 - i); if (p.m & bit) continue; t.push(names[i] + ((p.v & bit) ? '′' : '')); } return t.length > 1 ? '(' + t.join(' + ') + ')' : t[0] || '0'; }).join('');
};
})();
