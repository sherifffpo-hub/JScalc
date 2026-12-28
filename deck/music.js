/* The iPad's song list. A Shortcut on the iPad sends it here once; the page then shows it.
   Shortcuts sends each column as one text with a song per line. */
'use strict';
const MAX = 20000;
const column = v => (Array.isArray(v) ? v.map(String) : typeof v === 'string' ? v.replace(/\r/g, '').replace(/\n+$/, '').split('\n') : []).map(s => s.trim().slice(0, 300));
function parse(b){
  const t = column(b.title), a = column(b.artist), l = column(b.album);
  // a song without an artist or album leaves no line, so a column of another length cannot be matched up
  const okA = a.length === t.length, okL = l.length === t.length, seen = new Set(), songs = [];
  for (let i = 0; i < t.length && songs.length < MAX; i++){
    if (!t[i]) continue;
    const s = [t[i], okA ? a[i] : '', okL ? l[i] : ''], k = JSON.stringify(s);
    if (!seen.has(k)){ seen.add(k); songs.push(s); }
  }
  return { songs, artists: okA && songs.some(s => s[1]) };
}
module.exports = { parse };
