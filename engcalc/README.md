# EngCalc

A touch-screen engineering calculator for students: scientific calculator, function graphing, equation and system solving, calculus, matrices, a logic-circuit simulator with truth tables and simplification, a step-by-step electric-circuit solver, a handwriting notes pad, K-maps, number bases, unit conversion and resistor color codes.

- Try it on any device: open `index.html` in a browser.
- Run it on the device (Raspberry Pi): see `HARDWARE.md`, then run `pi/setup.sh`.
- Parts and cost: `BOM.md`.
- Code: `js/core.js` (math engine), `js/logic.js` (Boolean simplification), and one file per app.

## Screenshots

| | |
|---|---|
| ![Calculator](screenshots/1_calc.png) | ![Function graphs](screenshots/2_graph.png) |
| ![Equation solver](screenshots/3_solve.png) | ![Logic circuit simulator](screenshots/4_logic.png) |
| ![Electric circuit solver](screenshots/5_circuits.png) | ![Engineering tools](screenshots/6_tools.png) |
| ![Notes](screenshots/7_notes.png) | |

## Electric circuit solver ("Circuits" screen)

Draw a DC circuit (resistors, voltage and current sources, dependent sources VCVS/CCVS/VCCS/CCCS, ground, terminals a/b) and the device solves it step by step, in the same order as the course lectures:

- **Nodal:** choose the reference node, KCL at every node, a supernode for sources between two nodes plus its KVL equation, substitution for dependent sources, standard form, solution by determinants (Cramer's rule), and a table of voltages, currents and power.
- **Mesh:** clockwise mesh currents, KVL for every mesh, a supermesh for a shared current source plus its constraint equation, solved the same way.
- **Thévenin / Norton:** v<sub>oc</sub>, i<sub>sc</sub> and R<sub>t</sub> (by reduction, by V<sub>t</sub>/I<sub>n</sub>, or with a test source when dependent sources are present), drawings of both equivalents, and maximum power transfer (R<sub>L</sub> = R<sub>t</sub>).
- **Superposition:** each source acting alone (V → short, I → open, dependent sources stay on) and the sum of the contributions.
- **Series / Parallel:** step-by-step reduction to R<sub>eq</sub>, then back with voltage division and current division.

Every result is checked against a reference MNA solution and against power balance (ΣP = 0). Code: `js/elecsolve.js` (engine, no DOM, also runs in Node) and `js/elec.js` (drawing and UI). The F16 hardware key toggles between the logic and electric circuit screens.

Built-in examples follow the lectures: nodal (3.1 A / −1.4 A), mesh (42 V / 10 V), supermesh (shared 7 A source), Thévenin with a dependent source (v<sub>x</sub>/4), a supernode, a Wheatstone bridge, series/parallel with division, and a lab circuit.

## Notes (handwriting)

A notebook page for a stylus or finger: pen with pressure, highlighter, stroke eraser (or the stylus eraser end), five ink colors and three sizes, undo/redo, grid, lined, dotted or plain paper, multiple pages, and export of a page as PNG. Once a stylus is used, finger touches are ignored (palm rejection). Notes are saved on the device automatically. Code: `js/notes.js`.

## Folders

| Folder | Contents |
|---|---|
| `js/` | App code |
| `vendor/` | math.js (bundled so the device works offline) |
| `pi/` | Raspberry Pi kiosk setup script |
| `assembly/` | Interactive 3D assembly guide |
| `concept/` | Product concept renders |
| `screenshots/` | App screenshots |
