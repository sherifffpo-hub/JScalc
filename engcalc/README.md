# JScalc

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

Drawing: tap a part, then tap the grid (drag before letting go to adjust; double-tap a tool to place several). Drop a part on a wire to insert it there. Pins snap to nearby wires. Wire by dragging from a pin, or tap a pin and then tap where the wire goes (it keeps going from empty grid points). Open terminals are marked red, and a floating bar next to the selection rotates or deletes it. The answer card above the steps (node voltages, each element's voltage and current, V<sub>th</sub>/R<sub>th</sub>, R<sub>eq</sub>) updates live while you draw.

Every result is checked against a reference MNA solution and against power balance (ΣP = 0). Code: `js/elecsolve.js` (engine, no DOM, also runs in Node) and `js/elec.js` (drawing and UI). The F16 hardware key toggles between the logic and electric circuit screens.

Built-in examples follow the lectures: nodal (3.1 A / −1.4 A), mesh (42 V / 10 V), supermesh (shared 7 A source), Thévenin with a dependent source (v<sub>x</sub>/4), a supernode, a Wheatstone bridge, series/parallel with division, and a lab circuit.

## Notes (handwriting)

A notebook page for a stylus or finger: pen with pressure, highlighter, stroke eraser (or the stylus eraser end), five ink colors and three sizes, undo/redo, grid, lined, dotted or plain paper, multiple pages, and export of a page as PNG. Once a stylus is used, finger touches are ignored (palm rejection). Notes are saved on the device automatically. Code: `js/notes.js`.

**Smart suggestions** (light-bulb button): the page is read as you write (`js/ink.js`, a small CNN in `js/hwnet.js` trained on MNIST + HASYv2 for 0–9 x y + ( ) / f, plus geometric rules for − = . and exponents).

- Write a **truth table** of 0/1 (X = don't care): it offers to draw the **K-map** with the groups next to your table, then the **logic circuit** (AND–OR with NOT gates), and can open the circuit in the Logic simulator.
- Write an **equation** such as `2x + 3 = 7` or `x² − 5x + 6 = 0`: it gives x with the steps (collect terms, divide, or the quadratic formula) and can write the answer on the page.
- Write a **function** such as `y = x² − 4x + 3`: it shows how to study it (intercepts, roots, derivative, maxima and minima, end behaviour) and can plot it in Graph.
- What it read is shown in an editable box. Fix a misread symbol there and the answer updates.

## Machine Design ("Mech" screen)

The MSE241 machine-element topics, each with the lecture's worked examples as presets and a live step-by-step solution:

- **Power screws:** helix and friction angles, torque and effort to raise/lower (with collar friction), efficiency, self-locking; inclined plane.
- **Fits & tolerances (ISO 286):** any fit such as `30H7/p6`, giving tolerance unit, IT grades, fundamental deviations, limits, clearance/interference, fit type and a tolerance-zone diagram.
- **Surface roughness:** R<sub>a</sub> from heights, N-grade, symbol, manufacturing processes.
- **Helical springs:** stress (Wahl), deflection, stiffness, maximum load, full design with SWG wire, turns and free length, spring index.
- **Riveted joints:** tearing/shearing/crushing strength and efficiency, structural joint design (Unwin), eccentrically loaded rivet/bolt groups.
- **Bolted joints:** tightening torque, stiffness, pre-load and maximum bolt load, pressure-vessel covers, brackets tilting about an edge, Soderberg fatigue check.
- **Welded joints:** transverse and parallel fillet welds (static and fatigue), plate joints, circular welds in torsion/bending, long welds in torsion, butt welds, eccentric weld groups.

Code: `js/mechcalc.js` (engine, no DOM, runs in Node) and `js/mech.js` (screen).

## Tests

```
node tests/mech.test.js   # machine design vs. the lecture answers (163 checks)
node tests/elec.test.js   # 600 random circuits: KCL/KVL, nodal = mesh = MNA, superposition, Thévenin
node tests/ink.test.js    # handwriting reader on synthetic handwriting + equation/function solvers
```

## Folders

| Folder | Contents |
|---|---|
| `js/` | App code |
| `vendor/` | math.js (bundled so the device works offline) |
| `pi/` | Raspberry Pi kiosk setup script |
| `assembly/` | Interactive 3D assembly guide |
| `concept/` | Product concept renders |
| `screenshots/` | App screenshots |
