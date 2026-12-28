/* Lab (MATLAB-style) engine checks: the language, the numeric library, strings, symbolic math, control,
   the figure model and the worker host. When GNU Octave is installed, a second pass runs the same
   expressions in Octave and compares the numbers.
   node tests/ml.test.js */
'use strict';
const M = require('../js/ml-ctrl.js');
// ml-host.js is a browser / worker script: give it the globals it expects
global.self = global; global.EC = {ml: M};
require('../js/ml-host.js');
const {execFileSync} = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
let pass = 0, fail = 0;
const ok = (name, c, info = '') => { if (c) pass++; else { fail++; console.log('FAIL', name, info); } };
const has = cmd => { try { execFileSync('which', [cmd], {stdio: 'ignore'}); return true; } catch (e) { return false; } };

function session(){
  let o = '';
  const ip = new M.Interp({out: s => { o += s; }, width: 90});
  return {ip, run(c){ o = ''; ip.run(c); return o; }, get: n => ip.base.vars.get(n)};
}
const S = session();
const out = c => { try { return S.run(c); } catch (e){ return 'ERROR: ' + e.message; } };
const val = (c, name = 'x') => { S.run(c); return S.get(name); };
const nums = v => Array.from(v.re);
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const vnear = (name, c, want, tol = 1e-9) => {
  let v; try { v = val(c); } catch (e){ ok(name, false, e.message); return; }
  const got = nums(v); ok(name, got.length === want.length && got.every((g, i) => near(g, want[i], tol)), `got [${got.map(x => +x.toPrecision(10))}], want [${want}]`);
};
const sees = (name, c, want) => { const o = out(c); ok(name, o.includes(want), JSON.stringify(o.slice(0, 300))); };
const errs = (name, c, want) => { const o = out(c); ok(name, o.startsWith('ERROR') && o.includes(want), JSON.stringify(o.slice(0, 200))); };

/* ---------- language ---------- */
sees('scalar display', 'x = 5', 'x = 5\n');
sees('matrix display', 'A = [1 2; 3 4]', 'A =\n     1     2\n     3     4\n');
sees('decimal matrix', 'B = [1.5 2; 3 4]', '1.5000    2.0000');
sees('semicolon hides', 'y = 3;', '');
ok('semicolon prints nothing', out('y = 3;') === '');
sees('ans', '2 + 3', 'ans = 5');
sees('colon range', 'r = 1:2:9', '1     3     5     7     9');
vnear('end in index', 'v = 10:10:50; x = v(end-1);', [40]);
vnear('logical index', 'v = [5 -1 3 -7]; x = v(v > 0);', [5, 3]);
vnear('growth on assign', 'clear z; z(3) = 7; x = z;', [0, 0, 7]);
vnear('delete elements', 'v = 1:5; v([2 4]) = []; x = v;', [1, 3, 5]);
vnear('colon reshape', 'A = magic(3); x = A(:)\';', [8, 3, 4, 1, 5, 9, 6, 7, 2]);
vnear('linear index of matrix', 'A = magic(4); x = A(6);', [11]);
vnear('row and column', 'A = magic(4); x = A(2:3, [1 end]);', [5, 9, 8, 12]);
vnear('if/elseif/else', 'n = 7; if n < 0, x = -1; elseif n == 0, x = 0; else, x = 1; end', [1]);
vnear('for over matrix columns', 's = 0; for c = [1 2; 3 4], s = s + c(1)*c(2); end; x = s;', [3 + 8]);
vnear('while + break', 'k = 0; while true, k = k + 1; if k >= 5, break; end, end; x = k;', [5]);
vnear('continue', 's = 0; for k = 1:10, if mod(k, 2), continue; end, s = s + k; end; x = s;', [30]);
vnear('switch with cell case', "c = 'b'; switch c, case {'a','b'}, x = 1; otherwise, x = 2; end", [1]);
vnear('switch numeric', 'switch 3, case 1, x = 10; case 3, x = 30; end', [30]);
vnear('try/catch', 'try, error(\'my:id\', \'bad %d\', 3); catch e, x = strcmp(e.identifier, \'my:id\') + strcmp(e.message, \'bad 3\'); end', [2]);
vnear('anonymous function capture', 'a = 2; f = @(t) a*t.^2; a = 100; x = f(3);', [18]);
vnear('function handle to builtin', 'f = @sin; x = f(pi/2);', [1]);
vnear('nested anonymous', 'g = @(f, v) f(v) + 1; x = g(@(t) t*10, 4);', [41]);
vnear('short-circuit', 'x = 0; if x ~= 0 && 1/x > 1, x = 5; end', [0]);
vnear('elementwise vs matrix', 'A = [1 2; 3 4]; x = [A.*A, A*A];', [1, 9, 4, 16, 7, 15, 10, 22]);
vnear('transpose complex', 'z = [1+2i 3]; x = imag(z\');', [-2, 0]);
vnear('nonconjugate transpose', 'z = [1+2i 3]; x = imag(z.\');', [2, 0]);
vnear('1./x lexes as elementwise', 'x = 1./[1 2 4];', [1, 0.5, 0.25]);
vnear('2.^x', 'x = 2.^[1 2 3];', [2, 4, 8]);
vnear('implicit expansion', 'x = [1; 2] + [10 20];', [11, 12, 21, 22]);
vnear('comparison chain', 'x = (1:5 > 2) & (1:5 < 5);', [0, 0, 1, 1, 0]);
vnear('struct field', 'clear s; s.a = 1; s.b.c = [1 2 3]; x = s.b.c(2);', [2]);
vnear('struct array', 'clear s; s(2).v = 5; s(1).v = 3; x = [s.v];', [3, 5]);
vnear('dynamic field', "s = struct(); f = 'speed'; s.(f) = 9; x = s.speed;", [9]);
vnear('cell brace', "c = {1, 'two', [3 4]}; x = c{3}(2);", [4]);
vnear('cell comma list', 'c = {1, 2, 3}; x = [c{:}];', [1, 2, 3]);
vnear('numel of cell', 'c = cell(2, 3); x = numel(c);', [6]);
vnear('global', 'global G; G = 4; x = G;', [4]);
vnear('command syntax', 'format long; x = 1; format short', [1]);
sees('string concat', "s = ['ab', 'cd']", "s = 'abcd'");
sees('double-quoted string', 's = "hi" + " there"', 's = "hi there"');
sees('string scalar', 's = "a" + 1', 's = "a1"');
sees('string array', 't = ["ab" "cde"]', '1×2 string array\n    "ab"    "cde"');
vnear('strlength', 'x = strlength(["ab" "cde"]);', [2, 3]);
sees('string functions return strings', 'u = upper("abc")', 'u = "ABC"');
sees('class string', 'c = class("x")', "c = 'string'");
sees('brace gives char', 'q = ["ab" "cd"]; c = q{2}', "c = 'cd'");
vnear('double of string', 'x = double("3.5") * 2;', [7]);
vnear('string compare', 'x = ["a" "b"] == "b";', [0, 1]);
sees('switch on string', 'switch "two", case {"one", "two"}, disp("hit"), end', 'hit');
sees('split/join', 'j = join(split("a b c"), "-")', 'j = "a-b-c"');
sees('plot accepts strings', 'figure; plot(1:3, "LineWidth", 2); title("T"); disp("ok")', 'ok');
vnear('cov of two vectors (MATLAB gives 2x2)', 'x = cov([1 2 3 4], [2 4 6 9]);', [1.6666666666666667, 3.8333333333333335, 3.8333333333333335, 8.916666666666666]);
sees('line continuation', 'x = 1 + ...\n 2', 'x = 3');
sees('block comment', '%{\nignored\n%}\nq = 4', 'q = 4');
sees('complex display', 'z = 3 + 4i', 'z =\n   3.0000 + 4.0000i');
ok('integers display as integers', /1000000\n/.test(out('w = [1 1000000]')) && !/e+/.test(out('w = [1 1000000]')));
sees('logical display', 't = 3 > 2', 't =\n  logical\n   1');
sees('empty display', 'e = []', 'e =\n     []');
sees('large numbers scale', 'w = [1.5 1000000]', '1.0e+06 *');
sees('int types saturate', 'i8 = int8(200)', 'i8 =\n  int8\n   127');
sees('char class', 'c = class(\'a\')', "c = 'char'");
errs('undefined variable', 'qqq + 1', "Unrecognized function or variable 'qqq'");
errs('dimension mismatch', '[1 2 3] + [1 2]', 'Arrays have incompatible sizes');
errs('index out of range', 'v = 1:3; v(5)', 'Index exceeds');
errs('error() message', "error('Custom %s', 'oops')", 'Custom oops');

/* ---------- functions in files ---------- */
{
  const T = session();
  T.ip.addFile('sq.m', 'function y = sq(x)\n  y = x.^2;\nend\n');
  T.ip.addFile('stats2.m', 'function [m, s, n] = stats2(v, varargin)\n  m = mean(v); s = std(v); n = nargin + numel(varargin);\n  if nargout < 2, disp(\'one output\'); end\nend\nfunction q = helper(x)\n  q = x;\nend\n');
  T.ip.addFile('fact.m', 'function r = fact(n)\n  if n <= 1\n    r = 1;\n  else\n    r = n * fact(n - 1);\n  end\nend\n');
  T.ip.addFile('scr.m', 'zz = sq(4) + 1;\n');
  T.ip.addFile('cnt.m', 'function c = cnt()\n  persistent k\n  if isempty(k), k = 0; end\n  k = k + 1; c = k;\nend\n');
  T.ip.addFile('vo.m', 'function varargout = vo()\n  for k = 1:nargout, varargout{k} = k * 10; end\nend\n');
  T.run('a = sq(3); [m, s, n] = stats2([2 4 6], 1, 2); f = fact(6); scr; cnt(); cnt(); c3 = cnt(); [p, q] = vo();');
  ok('function file', M.S(T.get('a')) === 9);
  ok('multiple outputs', M.S(T.get('m')) === 4 && near(M.S(T.get('s')), 2));
  ok('nargin with varargin', M.S(T.get('n')) === 5);
  ok('recursion', M.S(T.get('f')) === 720);
  ok('script file shares workspace', M.S(T.get('zz')) === 17);
  ok('persistent', M.S(T.get('c3')) === 3);
  ok('varargout', M.S(T.get('p')) === 10 && M.S(T.get('q')) === 20);
  ok('nargout < 2 prints', T.run('mm = stats2([1 2]);').includes('one output'));
  T.ip.addFile('odedemo.m', 'function y = odedemo()\n  [t, Y] = ode45(@rhs, [0 1], 1);\n  g = @(v) twice(v);\n  y = [Y(end) g(3)];\nend\nfunction d = rhs(t, y)\n  d = -y;\nend\nfunction r = twice(v)\n  r = 2*v;\nend\n');
  T.run('od = odedemo();');
  ok('handles to local functions', near(T.get('od').re[0], Math.exp(-1), 1e-5) && T.get('od').re[1] === 6);
  T.ip.addFile('other.m', 'function r = other()\n  r = twice(1);\nend\nfunction r = twice(v)\n  r = 100*v;\nend\n');
  T.run('o1 = other(); o2 = odedemo();');
  ok('same local name in two files', T.get('o1').re[0] === 100 && T.get('o2').re[1] === 6);
  ok('local function is private', (() => { try { T.run('helper(1)'); return false; } catch (e){ return /helper/.test(e.message); } })());
  T.run('w = local_in_script(4);\nfunction r = local_in_script(x)\n r = 2*x;\nend\n');
  ok('local function in a script', M.S(T.get('w')) === 8);
}

/* ---------- numeric library ---------- */
vnear('magic(4) row sums', 'x = sum(magic(4), 2)\';', [34, 34, 34, 34]);
vnear('det', 'x = det(magic(3));', [-360]);
vnear('inv', 'x = inv([2 1; 1 3]);', [0.6, -0.2, -0.2, 0.4]);
vnear('backslash', 'x = ([4 -2 1; -2 4 -2; 1 -2 4] \\ [11; -16; 17])\';', [1, -2, 3]);
vnear('least squares backslash', 'x = ([1 1; 1 2; 1 3] \\ [1; 2; 2])\';', [2 / 3, 0.5]);
vnear('eig symmetric', 'x = eig([2 1; 1 2])\';', [1, 3]);
vnear('eig complex pair', 'e = eig([0 1; -1 0]); x = sort(imag(e))\';', [-1, 1]);
vnear('svd', 'x = svd([3 0; 0 4])\';', [4, 3]);
vnear('rank', 'x = rank(magic(4));', [3]);
vnear('norm 2', 'x = norm([1 2; 3 4]);', [5.464985704219043]);
vnear('chol', 'x = chol([4 2; 2 3]);', [2, 0, 1, Math.SQRT2]);
vnear('expm rotation', 'x = expm([0 -pi/2; pi/2 0]);', [0, 1, -1, 0], 1e-12);
vnear('roots', 'x = sort(roots([1 -6 11 -6]))\';', [1, 2, 3]);
vnear('polyfit line', 'x = polyfit([1 2 3], [2 4 6], 1);', [2, 0], 1e-9);
vnear('polyval', 'x = polyval([1 0 -1], 3);', [8]);
vnear('conv/deconv', '[q, r] = deconv(conv([1 2], [1 3]), [1 3]); x = q;', [1, 2]);
vnear('interp1 linear', 'x = interp1([0 10], [0 100], 2.5);', [25]);
vnear('spline exact on cubic', 'x = spline(0:4, (0:4).^3, 2.5);', [15.625]);
vnear('trapz', 'x = trapz(0:0.5:2, (0:0.5:2).^2);', [2.75]);
vnear('integral', 'x = integral(@(t) t.^2, 0, 1);', [1 / 3], 1e-10);
vnear('integral to Inf', 'x = integral(@(t) exp(-t.^2), -Inf, Inf);', [Math.sqrt(Math.PI)], 1e-8);
vnear('integral2', 'x = integral2(@(x, y) x.*y, 0, 1, 0, 2);', [1], 1e-8);
vnear('fzero', 'x = fzero(@(t) cos(t) - t, [0 1]);', [0.7390851332151607], 1e-9);
vnear('fminbnd', 'x = fminbnd(@(t) (t - 2).^2 + 1, 0, 5);', [2], 1e-5);
vnear('fminsearch', 'x = fminsearch(@(p) (p(1) - 1)^2 + (p(2) - 2)^2, [0 0]);', [1, 2], 1e-3);
vnear('fsolve', 'x = fsolve(@(p) [p(1)^2 + p(2)^2 - 4; p(1) - p(2)], [1; 1])\';', [Math.SQRT2, Math.SQRT2], 1e-6);
vnear('ode45 decay', '[t, y] = ode45(@(t, y) -y, [0 1], 1); x = y(end);', [Math.exp(-1)], 1e-5);
vnear('ode45 system', '[t, y] = ode45(@(t, y) [y(2); -y(1)], [0 pi], [0; 1]); x = y(end, :);', [0, -1], 1e-4);
vnear('fft', 'x = abs(fft([1 2 3 4]));', [10, Math.SQRT2 * 2, 2, Math.SQRT2 * 2]);
vnear('fft non power of two', 'x = real(ifft(fft([1 2 3 4 5])));', [1, 2, 3, 4, 5], 1e-12);
vnear('filter', 'x = filter(1, [1 -0.5], [1 1 1]);', [1, 1.5, 1.75]);
vnear('cumsum/cumprod', 'x = [cumsum(1:4) cumprod(1:4)];', [1, 3, 6, 10, 1, 2, 6, 24]);
vnear('max with index', '[m, i] = max([3 9 2]); x = [m i];', [9, 2]);
vnear('sort descend with index', '[s, i] = sort([3 1 2], \'descend\'); x = [s i];', [3, 2, 1, 1, 3, 2]);
vnear('unique', 'x = unique([3 1 2 3 1]);', [1, 2, 3]);
vnear('mean/median/std', 'x = [mean([1 2 3 4]) median([3 1 4 1 5]) std([2 4 4 4 5 5 7 9])];', [2.5, 3, 2.138089935299395]);
vnear('mod and rem', 'x = [mod(-7, 3) rem(-7, 3) mod(5.5, 2)];', [2, -1, 1.5]);
vnear('gcd/lcm/factorial/nchoosek', 'x = [gcd(12, 18) lcm(4, 6) factorial(5) nchoosek(5, 2)];', [6, 12, 120, 10]);
vnear('primes', 'x = primes(20);', [2, 3, 5, 7, 11, 13, 17, 19]);
vnear('rounding', 'x = [floor(-2.5) ceil(-2.5) round(-2.5) fix(-2.5)];', [-3, -2, -3, -2]);
vnear('gamma/erf', 'x = [gamma(5) erf(0.5)];', [24, 0.5204998778130465]);
vnear('sqrt of negative', 'x = imag(sqrt(-4));', [2]);
vnear('meshgrid', '[X, Y] = meshgrid(1:3, 1:2); x = X + 10*Y;', [11, 21, 12, 22, 13, 23]);
vnear('kron', 'x = kron([1 2], [1; 1]);', [1, 1, 2, 2]);
vnear('reshape', 'x = reshape(1:6, 2, 3)\';', [1, 3, 5, 2, 4, 6]);
vnear('circshift', 'x = circshift(1:5, 2);', [4, 5, 1, 2, 3]);
vnear('find', 'x = find([0 1 0 1]);', [2, 4]);
vnear('accumarray', 'x = accumarray([1; 2; 1], [10; 20; 30])\';', [40, 20]);
vnear('rng reproducible', 'rng(0); a = rand; rng(0); x = rand - a;', [0]);
vnear('rand default stream (MATLAB values)', 'rng default; x = rand(1, 3);', [0.8147236863931789, 0.9057919370756192, 0.1269868162935061], 1e-12);
vnear('randi range', 'rng(3); r = randi([5 9], 1, 200); x = [min(r) >= 5, max(r) <= 9];', [1, 1]);
vnear('int arithmetic rounds', 'x = double(int32(7) / int32(2));', [4]);
vnear('uint8 saturates', 'x = double(uint8(250) + 10);', [255]);

/* ---------- strings, cells, structs ---------- */
sees('sprintf', "s = sprintf('%5.2f|%d|%s', pi, 42, 'ab')", "s = ' 3.14|42|ab'");
sees('sprintf recycles format', "s = sprintf('%d,', [1 2 3])", "s = '1,2,3,'");
sees('fprintf', "fprintf('a=%g\\n', 0.5)", 'a=0.5\n');
sees('num2str', 's = num2str(pi)', "s = '3.1416'");
sees('mat2str', 's = mat2str([1.5 2; 3 4])', "s = '[1.5 2;3 4]'");
sees('strsplit/strjoin', "s = strjoin(strsplit('a,b,c', ','), '-')", "s = 'a-b-c'");
sees('regexprep', "s = regexprep('abc123', '\\d', 'X')", "s = 'abcXXX'");
sees('regexp tokens', "t = regexp('x=12, y=7', '(\\w)=(\\d+)', 'tokens'); s = t{2}{2}", "s = '7'");
sees('upper/strtrim', "s = upper(strtrim('  hi  '))", "s = 'HI'");
sees('strrep', "s = strrep('hello world', 'o', '0')", "s = 'hell0 w0rld'");
sees('num2str matrix', 's = num2str([1 2 3])', "s = '1  2  3'");
vnear('str2double', "x = str2double('3.25e2');", [325]);
vnear('strcmp/strcmpi', "x = [strcmp('a', 'a') strcmpi('A', 'a') strcmp('a', 'b')];", [1, 1, 0]);
vnear('contains/startsWith', "x = [contains('engineering', 'gin') startsWith('lab', 'la')];", [1, 1]);
vnear('cellfun', "x = cellfun(@numel, {'ab', 'cde', ''});", [2, 3, 0]);
vnear('cellfun UniformOutput', "c = cellfun(@(s) [s s], {'a', 'b'}, 'UniformOutput', false); x = double(c{2});", [98, 98]);
vnear('arrayfun', 'x = arrayfun(@(t) t^2, 1:4);', [1, 4, 9, 16]);
vnear('struct()', "s = struct('a', 1, 'b', 'x'); x = [isfield(s, 'a') isfield(s, 'z') numel(fieldnames(s))];", [1, 0, 2]);
vnear('struct array from cell', "s = struct('v', {1, 2, 3}); x = numel(s);", [3]);
sees('struct display', 's = struct(\'name\', \'Motor\', \'kW\', 1.5)', "name: 'Motor'");
sees('cell display', "c = {1, 'two'}", "{[1]}    {'two'}");
sees('dec2bin/hex2dec', "s = dec2bin(10)", "s = '1010'");
vnear('hex2dec', "x = hex2dec('FF');", [255]);
sees('disp of matrix', 'disp([1 2; 3 4])', '     1     2\n     3     4\n');
sees('eval', "eval('ee = 6*7')", 'ee = 42');
sees('who', 'clear; aa = 1; bb = 2; who', 'aa  bb');
sees('isa/class', "s = class(int16(3))", "s = 'int16'");
sees('func2str', 'f = @(x) x.^2 + 1; s = func2str(f)', "s = '@(x)x.^2+1'");
sees('help', 'help linspace', 'linspace');
sees('tic/toc', 't0 = tic; el = toc(t0) >= 0', 'el =\n  logical\n   1');

/* ---------- symbolic ---------- */
sees('syms + diff', 'syms x; d = diff(x^3 + 2*x)', 'd =\n3*x^2 + 2');
sees('int indefinite', 'syms x; F = int(x^3 - 6*x^2 + 11*x - 6)', 'x^4/4 - 2*x^3 + (11*x^2)/2 - 6*x');
sees('int definite', 'syms x; I = int(x^2, 0, 1)', 'I =\n1/3');
sees('solve (sorted)', 'syms x; r = solve(x^2 - 4 == 0, x)', '-2\n 2');
/* ---------- dsolve: each solution against a Runge–Kutta run of the same equation written here by hand ---------- */
{
  // f(t, [y, y′, …]) → derivatives; the solution text is evaluated at t1
  const rk4 = (f, t, y, t1, n = 4000) => { const h = (t1 - t) / n, ax = (u, k, c) => u.map((x, i) => x + c * k[i]); for (let i = 0; i < n; i++){ const a = f(t, y), b = f(t + h / 2, ax(y, a, h / 2)), c = f(t + h / 2, ax(y, b, h / 2)), d = f(t + h, ax(y, c, h)); y = y.map((x, j) => x + h / 6 * (a[j] + 2 * b[j] + 2 * c[j] + d[j])); t += h; } return y; };
  const ode = (name, code, f, t0, y0, t1, v = 't') => { let g = NaN; try { S.run(`clear; ${code}; x = double(subs(S,${v},${t1}));`); g = S.get('x').re[0]; } catch (e){ g = e.message; } const w = rk4(f, t0, y0, t1)[0]; ok('dsolve ' + name, near(g, w, 1e-7), `got ${g}, want ${w}`); };
  const {sin, cos, exp} = Math;
  ode('decay', 'syms y(t); S = dsolve(diff(y,t) == -2*y, y(0)==3)', (t, [y]) => [-2 * y], 0, [3], 1.3);
  ode('two real roots', 'syms y(t); Dy = diff(y); S = dsolve(diff(y,t,2)+3*Dy+2*y==0, [y(0)==1, Dy(0)==0])', (t, [y, p]) => [p, -3 * p - 2 * y], 0, [1, 0], 1.3);
  ode('complex roots, sine force', 'syms y(t); Dy = diff(y); S = dsolve(diff(y,t,2)+2*Dy+5*y==sin(3*t), y(0)==1, Dy(0)==-1)', (t, [y, p]) => [p, sin(3 * t) - 2 * p - 5 * y], 0, [1, -1], 2);
  ode('resonance', 'syms y(t); Dy = diff(y); S = dsolve(diff(y,t,2)+4*y==cos(2*t), y(0)==0, Dy(0)==1)', (t, [y, p]) => [p, cos(2 * t) - 4 * y], 0, [0, 1], 2);
  ode('double root, t e^t', 'syms y(t); Dy = diff(y); S = dsolve(diff(y,t,2)-2*Dy+y==t*exp(t), y(0)==1, Dy(0)==0)', (t, [y, p]) => [p, t * exp(t) + 2 * p - y], 0, [1, 0], 1.5);
  ode('shifted sine and t² e^(-t) cos', 'syms y(t); Dy = diff(y); S = dsolve(diff(y,t,2)+y==3*sin(2*t+1)+t^2*exp(-t)*cos(t), y(0)==0, Dy(0)==0)', (t, [y, p]) => [p, 3 * sin(2 * t + 1) + t * t * exp(-t) * cos(t) - y], 0, [0, 0], 1.7);
  ode('sin² force', 'syms y(t); Dy = diff(y); S = dsolve(diff(y,t,2)+4*Dy+13*y==sin(t)^2, y(0)==1, Dy(0)==0)', (t, [y, p]) => [p, sin(t) ** 2 - 4 * p - 13 * y], 0, [1, 0], 1);
  ode('third order', 'syms y(t); D1 = diff(y); D2 = diff(y,2); S = dsolve(diff(y,t,3)-6*D2+11*D1-6*y==t, y(0)==1, D1(0)==0, D2(0)==2)', (t, [y, p, q]) => [p, q, t + 6 * q - 11 * p + 6 * y], 0, [1, 0, 2], .8);
  ode('fourth order, repeated complex roots', 'syms y(t); D1 = diff(y); D2 = diff(y,2); D3 = diff(y,3); S = dsolve(diff(y,t,4)+2*D2+y==0, y(0)==1, D1(0)==0, D2(0)==0, D3(0)==1)', (t, [y, p, q, r]) => [p, q, r, -2 * q - y], 0, [1, 0, 0, 1], 2);
  ode('irrational roots', 'syms y(t); D1 = diff(y); D2 = diff(y,2); S = dsolve(diff(y,t,3)+y==0, y(0)==1, D1(0)==0, D2(0)==0)', (t, [y, p, q]) => [p, q, -y], 0, [1, 0, 0], 2);
  ode('no exact roots', 'syms y(t); D1 = diff(y); D2 = diff(y,2); S = dsolve(diff(y,t,3)+D1+y==0, y(0)==1, D1(0)==0, D2(0)==0)', (t, [y, p, q]) => [p, q, -p - y], 0, [1, 0, 0], 2);
  ode('integrating factor', 'syms y(x); S = dsolve(diff(y,x) + 2*y/x == x, y(1)==1)', (x, [y]) => [x - 2 * y / x], 1, [1], 2.2, 'x');
  ode('variable coefficient', 'syms y(t); S = dsolve(diff(y,t) + y*cos(t) == cos(t), y(0)==4)', (t, [y]) => [cos(t) * (1 - y)], 0, [4], 2);
  ode('logistic with letters', 'syms y(t) r K y0; Q = dsolve(diff(y,t) == r*y*(1-y/K), y(0)==y0); S = subs(Q,{r,K,y0},{2,10,1})', (t, [y]) => [2 * y * (1 - y / 10)], 0, [1], 1.4);
  ode('RL circuit with letters', 'syms i(t) R L V; Q = dsolve(L*diff(i,t)+R*i==V, i(0)==0); S = subs(Q,{R,L,V},{4,2,10})', (t, [i]) => [(10 - 4 * i) / 2], 0, [0], .7);
  ode('forced oscillator with letters', 'syms y(t) w F w0; Dy = diff(y); Q = dsolve(diff(y,t,2)+w0^2*y==F*cos(w*t), y(0)==0, Dy(0)==0); S = subs(Q,{w,F,w0},{3,2,5})', (t, [y, p]) => [p, 2 * cos(3 * t) - 25 * y], 0, [0, 0], 1.1);
  ode('y² + 1', 'syms y(t); S = dsolve(diff(y,t) == 1+y^2, y(0)==0)', (t, [y]) => [1 + y * y], 0, [0], 1.2);
  ode('Bernoulli n = 3', 'syms y(t); S = dsolve(diff(y,t) == y - t*y^3, y(0)==1)', (t, [y]) => [y - t * y ** 3], 0, [1], 1.5);
  ode('negative branch', 'syms y(x); S = dsolve(diff(y,x) == x/y, y(0)==-2)', (x, [y]) => [x / y], 0, [-2], 1.5, 'x');
  ode('homogeneous', 'syms y(x); S = dsolve(diff(y,x) == (x+y)/x, y(1)==2)', (x, [y]) => [(x + y) / x], 1, [2], 3, 'x');
  ode('Cauchy–Euler', 'syms y(x); Dy = diff(y); S = dsolve(x^2*diff(y,x,2)-3*x*Dy+4*y==0, y(1)==1, Dy(1)==0)', (x, [y, p]) => [p, (3 * x * p - 4 * y) / (x * x)], 1, [1, 0], 2, 'x');
  ode('Cauchy–Euler, complex, forced', 'syms y(x); Dy = diff(y); S = dsolve(x^2*diff(y,x,2)+x*Dy+y==x^2, y(1)==1, Dy(1)==0)', (x, [y, p]) => [p, (x * x - x * p - y) / (x * x)], 1, [1, 0], 2, 'x');
  ode('variation of parameters', 'syms y(x); Dy = diff(y); S = dsolve(diff(y,x,2)+y==tan(x), y(0)==1, Dy(0)==0)', (x, [y, p]) => [p, Math.tan(x) - y], 0, [1, 0], 1, 'x');
  ode('system', 'syms x(t) y(t); [S,q] = dsolve(diff(x)==x+y+exp(2*t), diff(y)==4*x+y, x(0)==0, y(0)==1)', (t, [x, y]) => [x + y + exp(2 * t), 4 * x + y], 0, [0, 1], .9);
  ode('system with resonance', 'syms x(t) y(t); [S,q] = dsolve(diff(x)==y, diff(y)==-x+cos(t), x(0)==1, y(0)==0)', (t, [x, y]) => [y, -x + cos(t)], 0, [1, 0], 2);
  ode('repeated eigenvalue', 'syms x(t) y(t); [S,q] = dsolve(diff(x)==3*x-y, diff(y)==x+y, x(0)==1, y(0)==0)', (t, [x, y]) => [3 * x - y, x + y], 0, [1, 0], .8);
  ode('two masses', 'syms x(t) y(t); Dx = diff(x); Dy = diff(y); [S,q] = dsolve(diff(x,2)==-2*x+y, diff(y,2)==x-2*y, x(0)==1, Dx(0)==0, y(0)==0, Dy(0)==0)', (t, [x, p, y, q]) => [p, -2 * x + y, q, x - 2 * y], 0, [1, 0, 0, 0], 2);
  ode('old text form', "syms t; S = dsolve('D2y + 3*Dy + 2*y = 0','y(0)=1, Dy(0)=0')", (t, [y, p]) => [p, -3 * p - 2 * y], 0, [1, 0], 1.3);
  sees('dsolve boundary values', 'syms y(t); S = dsolve(diff(y,t,2)+y==0, y(0)==0, y(pi/2)==3)', '3*sin(t)');
  sees('dsolve general solution', 'syms y(t) a; S = dsolve(diff(y,t) == a*y)', 'C1*exp(a*t)');
  sees('dsolve struct for a system', 'syms x(t) y(t); S = dsolve(diff(x)==y, diff(y)==-x); S.x', 'C1*cos(t) + C2*sin(t)');
  errs('dsolve impossible conditions', 'syms y(t); S = dsolve(diff(y,t,2)+y==0, y(0)==0, y(pi)==3)', 'no solution satisfies');
  errs('dsolve nonlinear second order', 'syms y(t); S = dsolve(diff(y,t,2)==sin(y))', 'order 1 only');
  errs('dsolve no closed form', 'syms y(t); S = dsolve(diff(y,t) == sin(t*y))', 'ode45');
  sees('unknown function display', 'syms y(t); e = diff(y,t,2) == -y', 'diff(y(t), t, t) == -y(t)');
  sees('symbolic function', 'syms f(x); f(x) = x^2 + 1; f(3)', '10');
  sees('symbolic function of two variables', 'syms x z; f(x,z) = x*z^2; f(2,3)', '18');
}
sees('solve system', 'syms a b; [sa, sb] = solve(a + b == 3, a - b == 1)', 'sa =\n2');
sees('factor gives the factors', 'syms x; f = factor(x^6 - 1)', '[x - 1, x + 1, x^2 + x + 1, x^2 - x + 1]');
sees('expand', 'syms x; e = expand((x + 1)^2)', 'x^2 + 2*x + 1');
sees('simplify', 'syms x; s = simplify(sin(x)^2 + cos(x)^2)', 's =\n1');
sees('subs', 'syms x; v = subs(x^2 + 1, x, 3)', 'v =\n10');
sees('limit', 'syms x; L = limit(sin(x)/x, x, 0)', 'L =\n1');
sees('taylor', "syms x; t = taylor(exp(x), x, 'Order', 4)", 'x^3/6 + x^2/2 + x + 1');
sees('laplace', 'syms t s; F = laplace(exp(-2*t), t, s)', '1/(s + 2)');
sees('ilaplace', 'syms s t; f = ilaplace(1/(s + 3), s, t)', 'exp(-3*t)');
sees('sym matrix det', 'syms a; D = det([a 1; 1 a])', 'a^2 - 1');
vnear('double(sym)', 'syms x; x = double(subs(x^2, x, sym(1)/2));', [0.25]);
sees('vpa', 'v = vpa(pi, 10)', '3.141592654');
sees('latex', 'syms x; s = latex(x^2/2)', '\\frac{x^{2}}{2}');
vnear('sym2poly', 'syms x; x = sym2poly(x^2 - 3*x + 2);', [1, -3, 2]);
vnear('matlabFunction', 'syms x; f = matlabFunction(x^2 + 1); x = f(3);', [10]);

/* ---------- control ---------- */
sees('tf display', 'G = tf(1, [1 2 1])', '  s^2 + 2 s + 1');
sees('tf continuous', 'G = tf(1, [1 2 1])', 'Continuous-time transfer function.');
vnear('feedback dcgain', 'G = tf(3, [1 2]); T = feedback(G, 1); x = dcgain(T);', [0.6]);
vnear('poles', 'x = sort(pole(tf(1, [1 3 2])))\';', [-2, -1]);
vnear('zeros', 'x = zero(tf([1 4], [1 3 2]));', [-4]);
vnear('step final value', '[y, t] = step(tf(1, [1 1])); x = y(end);', [1], 2e-3);
vnear('stepinfo overshoot', 'si = stepinfo(tf(1, [1 1 1])); x = si.Overshoot;', [16.3034], 1e-3);
vnear('margin', 'G = tf(10, conv([1 1], conv([1 1], [1 1]))); [Gm, Pm, Wcg, Wcp] = margin(G); x = [Gm Pm Wcg Wcp];', [0.8, -7.0262, 1.7321, 1.9083], 1e-3);
vnear('bode point', '[m, p] = bode(tf(1, [1 1]), 1); x = [m p];', [Math.SQRT1_2, -45], 1e-9);
vnear('c2d zoh', 'Gd = c2d(tf(1, [1 1]), 0.1); [n, d] = tfdata(Gd, \'v\'); x = [n d];', [0, 0.09516258196404048, 1, -0.9048374180359595], 1e-9);
vnear('butter', '[b, a] = butter(2, 0.2); x = [b a];', [0.0674552738890719, 0.1349105477781438, 0.0674552738890719, 1, -1.1429805025399011, 0.4128015980961886], 1e-9);
vnear('ss -> tf', 'sys = ss([0 1; -2 -3], [0; 1], [1 0], 0); [n, d] = tfdata(tf(sys), \'v\'); x = d;', [1, 3, 2], 1e-9);

/* ---------- figure model ---------- */
{
  const T = session();
  T.run("x = 0:0.1:1; plot(x, x.^2, 'r--o'); hold on; plot(x, x); title('T'); xlabel('x'); legend('a', 'b'); grid on");
  const f = M.figData(T.ip);
  ok('figure created', f.length === 1 && f[0].axes.length === 1);
  const ax = f[0].axes[0];
  ok('two series held', ax.series.length === 2, ax.series.length);
  const s0 = ax.series[0];
  ok('line spec parsed', s0.ls === '--' && s0.marker === 'o' && s0.color[0] === 1 && s0.color[1] === 0, JSON.stringify([s0.ls, s0.marker, s0.color]));
  ok('labels', ax.title === 'T' && ax.xlabel === 'x' && ax.grid && ax.legend && ax.legend.labels.length === 2);
  T.run('figure; subplot(2, 1, 1); surf(peaks(10)); subplot(2, 1, 2); contourf(peaks(10)); colormap(jet); colorbar');
  const g = M.figData(T.ip)[1];
  ok('subplot axes', g.axes.length === 2 && g.axes[0].pos.m === 2);
  ok('surf is 3-D', g.axes[0].series[0].type === 'surf' && g.axes[0].view && g.axes[0].view[1] === 30);
  ok('colormap data sent', Array.isArray(g.cmapData) && g.cmapData.length > 2 && g.cmapData[0][2] > 0.4 && g.cmapData[0][0] < 0.1, JSON.stringify(g.cmapData[0]));
  T.run("figure; bar([1 2 3]); figure; histogram([1 2 2 3 3 3]); figure; pie([1 2]); close(3)");
  ok('close one figure', M.figData(T.ip).map(q => q.id).join() === '1,2,4,5', M.figData(T.ip).map(q => q.id).join());
  T.run('close all');
  ok('close all', M.figData(T.ip).length === 0);
  T.run('figure; step(tf(1, [1 1])); figure; bode(tf(1, [1 1]))');
  const fb = M.figData(T.ip);
  ok('step plots', fb[0].axes[0].series.length >= 1);
  ok('bode has two axes', fb[1].axes.length === 2 && fb[1].axes[0].xscale === 'log');
  const dirty = M.takeDirty(T.ip); ok('dirty figures taken once', dirty.length === 2 && M.takeDirty(T.ip).length === 0);
}

/* ---------- worker host ---------- */
{
  const msgs = [];
  const h = global.EC.mlHost(m => msgs.push(m), {});
  h.handle({type: 'run', id: 1, src: 'a = 1 + 1\nplot(1:3)', files: {}});
  const by = t => msgs.filter(m => m.type === t);
  ok('host prints', by('out').map(m => m.s).join('').includes('a = 2'));
  ok('host sends figures', by('figs').length === 1);
  ok('host sends workspace', by('ws')[0].vars.some(v => v.name === 'a' && v.value === '2' && v.cls === 'double'));
  ok('host done ok', by('done')[0].ok === true && by('done')[0].id === 1);
  msgs.length = 0; h.handle({type: 'run', id: 2, src: 'nosuchthing(1)'});
  ok('host error marked', by('out').some(m => m.err && /nosuchthing/.test(m.s)) && by('done')[0].ok === false);
  msgs.length = 0; h.handle({type: 'run', id: 3, file: 'main.m', files: {'main.m': 'r = twice(4);', 'twice.m': 'function y = twice(x)\ny = 2*x;\nend'}});
  ok('host runs files', by('ws')[0].vars.some(v => v.name === 'r' && v.value === '8'));
  msgs.length = 0; h.handle({type: 'dump'});
  const d = by('dump')[0]; ok('dump workspace', d && d.vars.some(([n]) => n === 'r'));
  const h2 = global.EC.mlHost(m => msgs.push(m), {});
  h2.handle({type: 'load', vars: d.vars}); msgs.length = 0; h2.handle({type: 'run', id: 4, src: 'r2 = r + 1;'});
  ok('load workspace', by('ws')[0].vars.some(v => v.name === 'r2' && v.value === '9'));
  const h3 = global.EC.mlHost(m => msgs.push(m), {maxSteps: 10000}); msgs.length = 0;
  h3.handle({type: 'run', id: 5, src: 'while true, end'});
  ok('step limit stops endless loop', by('out').some(m => m.err && /too long/.test(m.s)));
  const h4 = global.EC.mlHost(m => msgs.push(m), {input: q => '21'}); msgs.length = 0;
  h4.handle({type: 'run', id: 6, src: "v = input('n? ') * 2;"});
  ok('input hook', by('ws')[0].vars.some(v => v.name === 'v' && v.value === '42'));
  ok('builtin names listed', h.names().includes('linspace') && h.names().length > 500, h.names().length);
}

/* ---------- differential check against GNU Octave ---------- */
const OCT = [
  'magic(4)', 'magic(5)*2-1', 'inv([4 -2 1;-2 4 -2;1 -2 4])', 'det(magic(4)+eye(4))', '[4 -2;1 1]\\[2;3]', '[1 2;3 4]/[5 6;7 8]',
  'sort(eig([2 1 0;1 3 1;0 1 4]))', 'svd(magic(4))', 'rank(magic(6))', 'norm([3 4])', 'norm(magic(3))', 'norm(magic(3),1)', "norm(magic(3),'fro')",
  'norm(magic(3),Inf)', 'cond([1 2;3 4])', 'trace(magic(4))', 'kron([1 2;3 4],[1 1])', 'expm([0 1;-1 0])', 'sqrtm([4 1;0 9])', 'pinv([1 2;2 4])',
  'chol([4 2;2 3])', '[L,U,P] = lu([1 2;3 4]); x = L*U - P*[1 2;3 4];', '[Q,R] = qr([1 2;3 4]); x = abs(R);', 'rref([1 2 3;4 5 6])',
  'null([1 1;1 1])\'*null([1 1;1 1])', 'det(hilb(4))', 'inv(hilb(3))', 'vander([1 2 3])', 'toeplitz([1 2 3])', 'hankel([1 2 3])',
  'roots([1 -6 11 -6])', 'poly([1 2 3])', 'polyval([1 2 3],[0 1 2])', 'polyfit(1:5,[2.1 3.9 6.2 7.8 10.1],1)', 'conv([1 2 3],[1 -1])',
  '[q,r] = deconv([1 5 6 1],[1 2]); x = [q r];', 'polyder([1 2 3 4])', 'polyint([3 2 1])',
  'interp1([1 2 3],[10 20 30],[1.5 2.5])', "interp1(1:4,[1 4 9 16],2.5,'spline')", "interp1(1:5,[1 3 2 5 4],[1.5 3.7],'pchip')",
  "interp1(1:4,[1 4 9 16],[0.5 4.5],'linear','extrap')", 'spline(0:3,[0 1 8 27],1.5)', 'interp2([1 2;3 4],1.5,1.5)',
  'trapz(0:0.1:1,(0:0.1:1).^2)', 'cumtrapz([1 2 3 4])', 'cumsum([1 2;3 4],2)', 'cumprod(1:6)', 'diff([1 4 9 16 25],2)', 'gradient([1 4 9 16])',
  'prod([1 2;3 4])', 'mean([1 2;3 4],2)', 'median([3 1 4 1 5 9])', 'mode([1 2 2 3 3 3 4])', 'var([1 2 3 4 10])', 'std([1 2 3 4],1)',
  'max([1 5;7 2])', 'min([4 2 8;1 9 3],[],2)', '[m,i] = max([3 9 2 9]); x = [m i];', "sort([3 1 2],'descend')", 'sortrows([3 1;1 2;2 0])',
  'unique([3 1 2 3 1])', 'union([1 3],[2 3])', 'intersect([1 2 3],[2 3 4])', 'setdiff([1 2 3 4],[2 4])', 'ismember([1 5],[1 2 3])',
  'any([0 0;0 1])', 'all([1 1 0])', 'find([0 1 0 1 1])', 'nnz([1 0 2 0])', 'histc([1 2 2 3 5],1:5)', 'accumarray([1;2;1;3],[10;20;30;40])',
  'mod(-7,3)', 'rem(-7,3)', 'mod([5.5 -1.5],2)', 'gcd(12,18)', 'lcm(4,6)', 'factorial(0:5)', 'nchoosek(6,3)', 'primes(30)', 'isprime(1:12)', 'factor(360)',
  'floor([-2.5 2.5])', 'ceil([-2.5 2.5])', 'round([-2.5 2.5 0.5])', 'fix([-2.5 2.5])', 'sign([-2 0 3])', 'abs(-3+4i)', 'angle(-1)',
  '(1+2i)*(3-1i)', '(1+2i)/(3-1i)', 'conj(2+3i)', 'sqrt(-4)', 'exp(1i*pi/2)', 'log(-1)', '(-8)^(1/3)', 'nthroot(-27,3)', '[1+2i 3]\'',
  'sin(pi/6)', 'cos([0 pi/3])', 'tan(pi/4)', 'atan2(1,-1)', 'asin(0.5)', 'acos(-0.5)', 'sinh(1)', 'cosh(1)', 'tanh(0.5)', 'asinh(1)', 'acosh(2)', 'atanh(0.5)',
  'sind(30)', 'cosd(60)', 'atand(1)', 'log10(1000)', 'log2(8)', 'log1p(1e-10)', 'expm1(1e-10)', 'hypot(3,4)', 'exp(1)', 'power(2,10)', 'realmax > 1e308',
  'gamma([0.5 5 5.5])', 'erf([0.1 0.5 2])', 'erfc(0.5)', 'erfinv(0.5)', 'beta(2,3)', 'gammaln(10)', 'legendre(2,0.5)',
  'linspace(0,1,5)', 'logspace(0,2,3)', 'repmat([1 2],2,2)', 'reshape(1:6,2,3)', 'reshape(1:6,[],2)', 'fliplr([1 2 3])', 'flipud([1;2])',
  'rot90([1 2;3 4])', 'circshift(1:5,-2)', 'triu(magic(3))', 'tril(magic(3),-1)', 'diag([1 2 3])', 'diag(magic(3))', 'diag([1 2],1)', 'eye(2,3)',
  'cross([1 2 3],[4 5 6])', 'dot([1 2 3],[4 5 6])', '[X,Y] = meshgrid(1:3,1:2); x = X+10*Y;', 'cat(1,[1 2],[3 4])', 'horzcat([1;2],[3;4])',
  'size(zeros(3,4))', 'numel(magic(4))', 'length(zeros(3,7))', 'ndims(ones(2,3))', 'isempty([])', 'colon(1,3)',
  'bitand(12,10)', 'bitor(12,10)', 'bitxor(12,10)', 'bitshift(1,4)', 'bitshift(16,-2)',
  "dec2bin(10)", "dec2hex(255)", "hex2dec('1F')", "bin2dec('1010')", 'num2str(pi,8)', "sprintf('%5.2f|%d|%s',pi,42,'ab')", "sprintf('%e',12345.678)",
  "sprintf('%g %g',1e-5,123456789)", "upper('abc')", "strrep('hello world','o','0')", "strtrim(sprintf('  a b \\t'))", "fliplr('abc')",
  'num2str([1 2 3])', 'mat2str([1.5 2;3 4])', "regexprep('abc123','\\d','X')", "strjoin({'a','b'},'-')", 'int2str(2.7)', "lower('ABC')",
  "strcat('a','b','c')", "num2str(1e6)", "num2str(-0.5)", "num2str(123.456)", "deblank('ab   ')", "blanks(2)", "repmat('ab',1,3)",
  'double(int8(200))', 'double(uint8(-5))', 'double(int16(3.5))', 'double(int32(7)/int32(2))', 'double(intmax(\'int8\'))', 'double(intmin(\'int16\'))',
  'fzero(@(x) cos(x)-x,[0 1])', 'fminbnd(@(x) (x-2).^2,0,5)', 'integral(@(x) exp(-x.^2),0,1)', 'integral(@(x) 1./(1+x.^2),-Inf,Inf)',
  'quad(@(x) sin(x),0,pi)', 'integral2(@(x,y) x.*y,0,1,0,2)', '[t,y] = ode45(@(t,y) -2*y,[0 1],1); x = y(end);',
  'abs(fft([1 2 3 4]))', 'real(ifft(fft([1 2 3])))', 'abs(fft([1 0 -1 0 1]))', 'filter(1,[1 -0.5],[1 1 1])', 'filter([1 1]/2,1,[2 4 6])', 'conv2([1 2;3 4],[1 1])',
  'corrcoef([1 2 3 4],[2 4 6 9])', 'cellfun(@numel,{\'ab\',\'cde\',\'\'})', 'arrayfun(@(x) x^2,1:4)',
  'typecast(single(1),\'uint32\')', 'floor(log10(12345))', 'cumsum(ones(3),1)', 'sum(magic(4),2)', 'max(magic(4))', 'rat(0.75) == \'3/4\'',
  'kron(eye(2),[1 2])', 'trace(inv(magic(3)))', 'norm(inv([2 1;1 3])*[2 1;1 3]-eye(2)) < 1e-12', 'triu(ones(3),1)', 'histc([0.5 1.5 1.5 2.5],0:3)',
];
if (has('octave')){
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jscalc-ml-'));
  const code = c => /^\s*\[|;\s*x\s*=/.test(c) && /\bx\s*=/.test(c) ? c : `x = ${c};`;
  let script = 'more off\n';
  OCT.forEach((c, i) => { script += `try\n ${code(c)}\n if ischar(x), s = ['''' strrep(x, '''', '''''') '''']; else, s = mat2str(double(x), 17); end\n printf('@@%d %s\\n', ${i}, s);\ncatch err\n printf('@@%d ERR %s\\n', ${i}, err.message);\nend\nclear x\n`; });
  fs.writeFileSync(path.join(TMP, 'diff.m'), script);
  let res = '';
  try { res = execFileSync('octave', ['--no-gui', '--quiet', '--norc', path.join(TMP, 'diff.m')], {encoding: 'utf8', timeout: 180000, stdio: ['ignore', 'pipe', 'ignore']}); }
  catch (e){ res = e.stdout || ''; }
  const got = {}; for (const l of res.split('\n')){ const m = /^@@(\d+) (.*)$/.exec(l); if (m) got[m[1]] = m[2]; }
  let compared = 0;
  OCT.forEach((c, i) => {
    const o = got[i]; if (o == null || o.startsWith('ERR')) return; // not available in this Octave
    const T = session(); let mine;
    try { T.run(code(c)); mine = T.get('x'); } catch (e){ ok(`octave: ${c}`, false, 'JScalc error: ' + e.message); return; }
    const R = session(); let ref;
    try { R.run(`y = ${o};`); ref = R.get('y'); } catch (e){ return; }
    compared++;
    if (ref.k === 'num' && ref.cls === 'char' || mine.cls === 'char'){
      const a = M.charRows(mine).join('\n'), b = M.charRows(ref).join('\n');
      ok(`octave: ${c}`, a === b, `JScalc '${a}' vs Octave '${b}'`); return;
    }
    const same = mine.r === ref.r && mine.c === ref.c && Array.from(mine.re).every((x, k) => {
      const y = ref.re[k], xi = mine.im ? mine.im[k] : 0, yi = ref.im ? ref.im[k] : 0;
      const tol = /fminbnd|fzero|ode45|integral|quad/.test(c) ? 1e-5 : 1e-9;
      const close = (p, q) => (isNaN(p) && isNaN(q)) || p === q || Math.abs(p - q) <= tol * Math.max(1, Math.abs(q)) || Math.abs(p - q) < 1e-12;
      return close(x, y) && close(xi, yi);
    });
    ok(`octave: ${c}`, same, `JScalc ${mine.r}x${mine.c} [${Array.from(mine.re).slice(0, 8).map(x => +x.toPrecision(8))}${mine.im ? ' i:' + Array.from(mine.im).slice(0, 8).map(x => +x.toPrecision(8)) : ''}] vs Octave ${o.slice(0, 160)}`);
  });
  console.log(`compared ${compared} expressions with Octave`);
  fs.rmSync(TMP, {recursive: true, force: true});
} else console.log('octave not installed: differential checks skipped');

console.log(`${pass}/${pass + fail} Lab engine checks passed`);
process.exit(fail ? 1 : 0);
