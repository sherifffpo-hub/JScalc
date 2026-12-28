// Writing on paper: strokes are painted into a picture (uneven light, noise, thick pen, ruled paper, dark board), traced back by
// js/inkphoto.js and read by js/ink.js. Run: node tests/inkphoto.test.js
const path = require('path'), E = p => path.join(__dirname, '..', p);
globalThis.math = require(E('vendor/math.js')); require(E('js/hwnet.js'));
const I = require(E('js/ink.js')), P = require(E('js/inkphoto.js')), {tex} = require('./synthfont.js');
let sd=1;const R=()=>(sd=sd*16807%2147483647)/2147483647;
const photo=(S,{k=2.2,pen=5,rule=0,dark=0,noise=8,w=1200,h=420}={})=>{const g=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)g[y*w+x]=(dark?40:215)-(dark?-15:70)*(x/w)*(.4+.6*y/h)+(R()-.5)*noise*2-(rule&&y%rule<2?28:0);
for(const s of S)for(let i=0;i<Math.max(1,s.p.length-1);i++){const a=s.p[i],b=s.p[i+1]||a,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*k)+1;for(let t=0;t<=n;t++){const X=(a[0]+(b[0]-a[0])*t/n)*k,Y=(a[1]+(b[1]-a[1])*t/n)*k,r=pen/2+(R()-.5)*.6;for(let y=Math.floor(Y-r);y<=Y+r;y++)for(let x=Math.floor(X-r);x<=X+r;x++)if(x>=0&&y>=0&&x<w&&y<h&&(x-X)**2+(y-Y)**2<=r*r)g[y*w+x]=(dark?215:50)+(R()-.5)*20;}}
const d=new Uint8ClampedArray(w*h*4);for(let i=0;i<w*h;i++){d[i*4]=d[i*4+1]=d[i*4+2]=g[i];d[i*4+3]=255}return{data:d,width:w,height:h}};
let ok = 0, n = 0, hard = 0; const T = (name, c, info) => { n++; if (c) ok++; else { hard++; console.log('FAIL', name, info || ''); } };
const C=[['2x+3=7'],['x^2-9=0'],['12x=36'],['3x+5=20'],[{n:['1'],d:['2']}],[{n:['x+1'],d:['2']},'=3'],[{r:['x+1']},'=3'],[{i:['0','1']},'x^2dx'],['2×3'],['12÷4'],['2π'],['sin(x)'],['y=x^2'],[{s:['n=1','10']},'n^2'],['x+y=10']];
const W = ['2x+3=7','x^2-9=0','12x=36','3x+5=20','1/2','(x+1)/2=3','√(x+1)=3','∫_0^1 x^2dx','2×3','12÷4','2π','sin(x)','y=x^2','Σ_(n=1)^10 n^2','x+y=10'];
let good = 0, all = 0;
for (const [nm, o] of [['plain', {}], ['thick pen', {pen: 9}], ['ruled', {rule: 62}], ['board', {dark: 1}], ['small', {k: 1.3, pen: 3}]]) C.forEach((p, i) => { const R = P.trace(photo(tex(p, 60, 80, 40, .025, i * 13 + 5).strokes, o)), r = I.analyze(R.strokes).map(q => q.text || q.kind).join(' | '); all++; if (r === W[i]) good++; else console.log('  misread', nm, W[i], '→', r); if (!i) T(nm + ': board seen as dark', R.dark === !!o.dark); });
T(`reads ${good} of ${all} photos (at least 88 %)`, good >= 0.88 * all);
T('blank paper gives nothing', P.trace(photo([], {})).strokes.length === 0);
T('blank ruled paper gives nothing', P.trace(photo([], {rule: 62})).strokes.length === 0, P.trace(photo([], {rule: 62})).strokes.length);
{ const S = [{p: [[100, 60], [160, 120]]}, {p: [[160, 60], [100, 120]]}], R = P.trace(photo(S)); T('a cross is two strokes', R.strokes.length === 2 && R.strokes.every(s => Math.abs(I.bbox([s]).w - 132) < 12), R.strokes.length); }
{ const R = P.trace(photo([{p: [[100, 60], [220, 60]]}])); T('a line keeps its ends', R.strokes.length === 1 && Math.abs(R.strokes[0].p[0][0] - 220) < 8 && Math.abs(R.strokes[0].p.at(-1)[0] - 484) < 8, JSON.stringify(R.strokes[0] && [R.strokes[0].p[0], R.strokes[0].p.at(-1)])); }
console.log(`${ok}/${n} photo checks passed`);
process.exit(ok === n ? 0 : 1);
