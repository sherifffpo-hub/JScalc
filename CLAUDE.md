# Rules for JScalc (set by the owner)

These hold for every change and every new feature.

1. **One step per line.** Worked solutions never put several steps on one line. Each `=` of a chain and each new statement goes under the one before it.
2. **Stacked fractions everywhere.** Every fraction in an answer or in the working is shown as top, line, bottom. Never `a/b` on one line. Units (`N/mm²`, `m/s`) are the only exception.
3. **Check results against outside problems** (course sheets, textbooks) before calling a calculator finished, and fix what differs.
4. When a problem has no solution, say so with `EC.NOWAY`. When only the program is at its limit, say that plainly instead.

How it works: `js/fracview.js` applies rules 1 and 2 to every `.eq`, `.stl li`, `.res`, `.eout`, `.msum` … on the page (`ROWS`, `WATCH`). Give new solution blocks one of those classes and write fractions as `a/b` or `(a + b)/(c)` in the source text.

## Working on the code

- Vanilla JS in `engcalc/`, no build step. Engines are plain files that also load in Node; tests are in `engcalc/tests` (`node tests/NAME.test.js`, `python3 tests/ui_test.py`).
- Every script and style in `index.html` carries the same `?v=` tag. Change it on each release.
- Lecture files, sheets, books and training data are never committed.
