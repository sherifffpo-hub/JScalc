// Handwriting pipeline check: synthetic handwriting (tests/synthfont.js, jittered single-stroke glyphs) is
// segmented, classified by the CNN, parsed and solved. Also checks the equation / function solvers.
const path = require('path'), E = p => path.join(__dirname, '..', p);
globalThis.math = require(E('vendor/math.js'));
require(E('js/hwnet.js')); const I = require(E('js/ink.js')); const {write, table, tex} = require('./synthfont.js');
let ok = 0, n = 0; const T = (name, got, exp) => { n++; const g = JSON.stringify(got), e = JSON.stringify(exp); if (g === e) ok++; else console.log('FAIL', name, 'got', g, 'exp', e); };
{
const eqs=[['2x+3=7',[2]],['3x-5=10',[5]],['5x=20',[4]],['x+8=2',[-6]],['4x-1=2x+9',[5]],['x^2-4=0',[-2,2]],['x^2-5x+6=0',[2,3]],['7=2x+1',[3]],['6x+4=16',[2]],['9-x=3',[6]]];
for(let s=1;s<=5;s++)for(const [e,a] of eqs){const {strokes}=write(e,40,100,40,.05,s*97+e.length);const b=I.analyze(strokes);
 const t=b.length===1&&b[0].kind==='line'?b[0].text:'('+b.map(q=>q.kind+':'+(q.text||'')).join('|')+')';
 T('read '+e+' s'+s,t,e); if(t===e){const w=I.work(t);T('solve '+e,w.res.ans.map(v=>+v.toFixed(6)),a);}}
// functions
for(const [e,r] of [['y=x^2-4x+3',[1,3]],['y=2x-6',[3]]]){const {strokes}=write(e,40,100,40,.04,11);const b=I.analyze(strokes);T('fn read '+e,b[0].text,e);const w=I.work(b[0].text);T('fn roots '+e,w.res.roots,r);}
// truth tables
const AND=[['0','0','0'],['0','1','0'],['1','0','0'],['1','1','1']];
const MAJ=[];for(let m=0;m<8;m++){const a=m>>2&1,b=m>>1&1,c=m&1;MAJ.push([a,b,c,(a+b+c>=2)?1:0].map(String));}
for(const [nm,tb,ones,lines] of [['AND',AND,[3],true],['AND-nolines',AND,[3],false],['MAJ',MAJ,[3,5,6,7],true]]){for(let s=1;s<=4;s++){const st=table(tb,60,60,34,lines,s*31);const b=I.analyze(st);const t=b.find(q=>q.kind==='table');T('table '+nm+' s'+s, t?t.outs[0].ones:b.map(q=>q.kind), ones);}}

}
{
const eqs=['2x+3=7','3x-5=10','x^2-4=0','4x-1=2x+9','12x=36','x/2=4','2(x+1)=10','y=3x+6'];
for(const H of [26,40,64])for(const j of [.03,.07])for(let s=1;s<=3;s++)for(const e of eqs){const {strokes}=write(e,40,100,H,j,s*13+e.length+H);const b=I.analyze(strokes);T(`read ${e} H${H} j${j} s${s}`,b.map(q=>q.text).join('|'),e);}
// two lines in one place
{const a=write('2x+3=7',40,100,40,.04,5).strokes,b=write('x^2-9=0',40,160,40,.04,6).strokes;const r=I.analyze(a.concat(b));T('two lines',r.map(q=>q.text),['2x+3=7','x^2-9=0']);}
// half adder (2 outputs) and XOR with header + don't care
const HA=[['0','0','0','0'],['0','1','1','0'],['1','0','1','0'],['1','1','0','1']];
for(let s=1;s<=3;s++){const r=I.analyze(table(HA,60,60,34,true,s*7)).find(q=>q.kind==='table');T('HA s'+s,r&&[r.n,r.nOut,r.outs[0].ones,r.outs[1].ones],[2,2,[1,2],[3]]);}
const T4=[];for(let m=0;m<16;m++){const b=[m>>3&1,m>>2&1,m>>1&1,m&1];T4.push([...b,[0,2,5,7,8,10,13,15].includes(m)?1:0].map(String));}
for(let s=1;s<=3;s++){const r=I.analyze(table(T4,60,60,30,true,s*5)).find(q=>q.kind==='table');T('4-input s'+s,r&&r.outs[0].ones,[0,2,5,7,8,10,13,15]);}
const DC=[['0','0','1'],['0','1','x'],['1','0','0'],['1','1','1']];
for(let s=1;s<=3;s++){const r=I.analyze(table(DC,60,60,34,true,s*3)).find(q=>q.kind==='table');T('dc s'+s,r&&[r.outs[0].ones,r.outs[0].dcs],[[0,3],[1]]);}
// solving checks
const chk=[['2(x+1)=10',[4]],['x/2=4',[8]],['12x=36',[3]],['x^2+1=0',[]],['x^3-8=0',[2]],['2x+3=2x+3',[]]];
for(const [e,a] of chk){const w=I.work(e);T('solve '+e,w.res.ans.map(v=>+v.toFixed(6)),a);}
const f=I.work('y=x^2-4x+3').res;T('vertex',f.stat.map(p=>[+p.x.toFixed(6),+p.y.toFixed(6),p.kind]),[[2,-1,'minimum']]);
const g=I.work('x^3-3x').res;T('cubic stat',g.stat.map(p=>[+p.x.toFixed(6),p.kind]),[[-1,'maximum'],[1,'minimum']]);T('cubic roots',g.roots.map(v=>+v.toFixed(6)),[-1.732051,0,1.732051]);

// fractions, roots, integrals, sums, × ÷ · and Greek letters
const C=[[[{n:['1'],d:['2']}],'1/2'],[[{n:['x+1'],d:['2']},'=3'],'(x+1)/2=3'],[['y=',{n:['1'],d:['x']}],'y=1/x'],[[{r:['x+1']},'=3'],'√(x+1)=3'],[[{r:['16']},'+2'],'√(16)+2'],[[{i:['0','1']},'x^2dx'],'∫_0^1 x^2dx'],[[{i:[]},'x^2dx'],'∫ x^2dx'],[[{s:['n=1','10']},'n^2'],'Σ_(n=1)^10 n^2'],[['2×3'],'2×3'],[['12÷4'],'12÷4'],[['2π'],'2π'],[['sin(x)'],'sin(x)'],[['cos(2x)'],'cos(2x)'],[['3x=',{n:['5'],d:['4']}],'3x=5/4'],[[{n:['-3+',{r:['5']}],d:['2']}],'(-3+√(5))/2'],[['x=',{n:['1'],d:['1+',{n:['1'],d:['2']}]}],'x=1/(1+1/2)'],[['e^2x'],'e^2x'],[['1.5+2.25'],'1.5+2.25'],[['tan(θ)=1'],'tan(θ)=1'],[[{i:['0','∞']},'e^xdx'],'∫_0^∞ e^xdx'],[['2α=8'],'2α=8'],[['3·4'],'3·4'],[['x^10=5'],'x^10=5']];
for(const [p,w] of C)for(const H of [30,48])for(const j of [.02,.04])for(let s=1;s<=3;s++)T(`built-up ${w} H${H} j${j} s${s}`,I.analyze(tex(p,60,120,H,j,s*37+H).strokes).map(q=>q.text||q.kind).join(' | '),w);
// two expressions far apart stay two; a line below another stays a line
{const a=tex([{n:['1'],d:['2']}],40,100,36,.02,3).strokes,b=tex(['2+3'],40,300,36,.02,4).strokes;T('two blocks',I.analyze(a.concat(b)).map(q=>q.text),['1/2','2+3']);}
}
console.log(`${ok}/${n} handwriting checks passed`);
// a few synthetic samples are deliberately hard (heavy jitter); require 97 %
if (ok < 0.97 * n) process.exit(1);
