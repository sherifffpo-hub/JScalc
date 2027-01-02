# JScalc

A study system for engineering students: your own character with XP, levels and ranks, a daily to-do list, courses with timetable, attendance, syllabus, spaced review, exams and grades, a focus timer, study stats, a shared study room and team projects. The engineering tools sit under **Tools**: scientific calculator, function graphing, equation and system solving, calculus, matrices, a logic-circuit simulator with truth tables and simplification, a step-by-step electric-circuit solver, a handwriting notes pad, K-maps, number bases, unit conversion, resistor color codes, developer tools, a MATLAB-style Lab and an Arduino simulator with a 3D bench.

- Try it on any device: open `index.html` in a browser.
- Run it on the device (Raspberry Pi): see `HARDWARE.md`, then run `pi/setup.sh`.
- Parts and cost: `BOM.md`.
- Code: `js/core.js` (math engine), `js/logic.js` (Boolean simplification), and one file per app.

## Study system

The calculator is still the base: the site opens on the **Calculator**. The side bar (bottom bar on a phone) has two groups:

- **Calculator**: Calc, Graph, Solve, Lab, Circuits, Logic, Mech, Tools, Dev, Notes.
- **Study life**: Today, Tasks, Courses, Calendar, Focus, Stats, Study room, Projects, Me.

Every answer with a division is drawn as a stacked fraction (the top, a line, the bottom) instead of "/": `3/4+1/6` answers **11 over 12** with ≈ 0.91667 beside it, `sqrt(3)/2` shows √3 over 2, and the solver, tools and circuit results do the same. Units such as m/s or km/h stay on one line.

Tapping a group opens it as a **mind map**: the group in the middle with a branch to each app (a ring on a laptop, a tree on a phone). On a laptop the open group also lists its apps under it in the side bar; on a phone the bar shows the two groups and the app in use. The study side asks for an account (name, university, character) the first time you go in; the round button at the top left is **Me**.

- **Character.** The first visit to Study life asks for a name, university and faculty/major (shown on your card) and a character: gender, 10 skin tones, 15 hair styles (middle part, long middle part, hijab and bald included), 15 hair colours, eyes and eye colour, eyebrows, mouth, facial hair, glasses, headphones/cap/earrings/freckles, 5 kinds of clothes and their colours. 🎲 makes a random one. Change it any time under Me.
- **XP and levels.** Level *L* needs round(80·L^1.35) XP; ranks E (level 1) · D (10) · C (20) · B (35) · A (50) · S (70). XP is recomputed from your data, so editing or deleting something fixes the total by itself, and it never goes below 0. A **+N XP** pop-up shows each change and a LEVEL UP screen shows each new level.

| Action | XP |
|---|---|
| Study | +1 per minute (at most 480 per entry) |
| Class attended / absent | +20 / −10 |
| Lecture Studied / Revised | +10 / +10 |
| Spaced review (+1, +3, +7 days after studying) | +5 each |
| Exam to-do done | +5 |
| Exam passed / failed (under half) | +2 × score / −2 × full mark |
| Task Easy / Medium / Hard done on time | +15 / +30 / +60 |
| Task done late / missed | +⅓ / −½ (no penalty if ticked "No penalty") |

- **Home.** Your character card (level bar, rank, INT, streak, today's minutes), today's quests (classes with Present / Absent / Cancelled, today's tasks, due reviews, exams in the next 3 days, the daily-minutes goal), a quick "add task", and **What to study first** (a priority from absences not made up, days since you last studied it, a near exam and how ready you are).
- **Tasks.** Title, Easy / Medium / Hard, course, due date and time, "No penalty". Tabs Today · Upcoming · Missed · Done · All. A missed task you really did can be fixed with "✓ I did it on time". Swipe left (or ×) to delete, with Undo for 5 s.
- **Courses.** Add courses (code, name, colour, university or extra) and the weekly timetable (day, time, lecture/lab/tutorial, room). A course page shows the letter grade so far, syllabus %, attendance and absences allowed (weekly classes × 14 × limit %, warns one before the limit), hours studied, the **Exam boss** for the next exam (its HP is 1 − readiness; readiness = 0.75 × lectures + 0.25 × exam to-do), midterm (20 marks, 25 %), final (40, 40 %) and coursework (sharing the coursework %), each with date, time, marks, weight, score and its own to-do list, the score you need in the final for your target letter, and the syllabus: tap a lecture to cycle Not started → Studied → Revised; review reminders follow; "+ Several" adds lectures 1–N; ▶ starts a focus session on that lecture.
- **Import timetable** (Courses → ⇪ Import timetable). Adds a whole lecture timetable, exam timetable or calendar week at once instead of typing each class. Give it a photo or screenshot (read on the device with Tesseract OCR from `vendor/tesseract`, nothing is uploaded), a file (the **PDF** from the university site, .ics from Google Calendar, .csv, .html saved from the portal, .txt) or text pasted from the university portal. A PDF is read from its own text with pdf.js (`vendor/pdfjs`), so there is no OCR and nothing to misread; a scanned PDF is read page by page as pictures. It reads course codes (ENG_201, CS102x, DSN202L, MATH1024, ECSE1109, CSE304-Electromagnetic Waves; OCR slips like `csi21` → CS121 and `KOO1` → K001 are fixed), days (English and Arabic), times ("From 08:00 to 09:30", "11am – 12:30pm", "08:45 \\ 11:45"), dates ("Monday, 28 Dec, 2026", 28/12/2026), rooms (K102, B145, ENG-G018, BlockF1-F1A03, Hall 1, lec.F1CR6), class type and group. An exam list may give the date or the time once on a line above its rows ("Monday 3 November, 2025", "Slot 1 (08:00-11:00)"), a start time and a length (09:30, 02:00) or a date cell wrapped onto the next line. A table with no course codes uses the subject column ("Digital Logic"), not the teacher, room or time, and joins the hours that follow each other into one class. Arabic from PDFs (presentation forms, tatweel) is turned into plain letters first. Rows are rebuilt from where each word sits, so a table read column by column still lines up. A grid timetable (days down the side, periods across the top, or the other way round) is read cell by cell; a class over two periods, a day cell merged over several rows, a smeared day name ("Teecday") or a lost day label are handled, and so is an Arabic grid with the day column on the right and the periods running right to left ("9.00 -9.50" … "5.10-6.00", 12 h times with dots). How long a class is comes from the cell's own borders on the picture: the reader spreads from the code to the cell's edges, so a merged cell over three hours is one class of three hours; a cell that writes its own time ("Lab 14:00 - 17:00") keeps it. A course legend under the table is not read as classes. Before reading, table lines are removed and dark header cells are turned light so the text in them can be read. A calendar screenshot (Google Calendar week view) is read block by block: each coloured event is found on the picture, its column gives the day (Sun first; changeable) and its text or its place on the grid gives the time. An editable preview lists new courses (with names from the exam table), classes and exams; exams of about 1½ h are set as Midterm and of 2½ h or more as Final; items already in your timetable are not ticked. Several pictures can be added before saving. The text that was read can be fixed by hand and read again.
- **Lectures and calendar.** Each lecture can have a date, start and end time and a room (✎ edits them). **Calendar** shows the month with every class from the weekly timetable (with its room), dated lectures, exams, task deadlines and review days; tap a day for its agenda and add your own items (section, study group…) with time and room. Set the term start and end under Me so classes only appear inside the term.
- **Focus.** Pomodoro 25/5 × 4, Pomodoro 50/10 × 3, Deep 120, Free (stops by itself after 4 h) and Custom. Only work time counts. The timer is saved as timestamps, so it keeps going through a reload or a locked phone; the screen stays awake, a bell rings between phases and the tab title shows the time left. Under 1 minute nothing is logged. When a session ends it offers to mark the lecture Studied. The study log can be added to by hand, edited and swiped away.
- **Stats.** Today, this week, streak, total hours, sessions, average session; minutes per day (14 days) and per week (8 weeks), XP per day, time by course, a grades table, exam results with the 50 % line, syllabus bars and the ranks.
- **Study room.** Create a room or join with its code. Everyone sits at one table with their character studying on a laptop; pausing the timer closes the laptop and the character naps (zZ); leaving picks the laptop up and walks away. "Show demo friends" fills the table to show how it looks.
- **Projects.** One space per team project: chat, files sorted into folders (upload or drop, open, delete), saved notes and links (pin the important ones), and members with an invite code.
- **Me.** Character, name, daily goal, absence limit, grade scale, switching between accounts on the device, export / import of your study data, and **Backup**: one file with everything on the device (notes, circuits, Lab, simulator, databases, accounts, study data, project files) that can be restored after clearing the browser or on another device. The private-server code is left out of the file. On a new device the welcome window offers the restore. Code: `js/backup.js`.

**Today the data stays on the device** (localStorage and IndexedDB), and the study room and projects reach the other tabs and accounts of the same browser. Putting them online for friends on other devices only means replacing `js/cloud.js`: the full plan (Firebase Auth + Firestore + Storage + Realtime Database, data model and security rules, or Supabase) is in `BACKEND.md`.

Code: `js/study-core.js` (the engine, no DOM, tested in Node), `js/cloud.js` (accounts and storage), `js/avatar.js` (characters), `js/study.js` (Home, Tasks, Courses, Focus, Stats, Me), `js/ttimport.js` (the timetable reader, no DOM, tested in Node), `js/study-import.js` (the import dialog and OCR), `js/social.js` (Study room, Projects, the mind maps).

## Look: space

The whole app floats in deep space: a live 3D starfield (three.js, `js/space.js`) drifts behind glass panels with hairline edges, spaced mono capitals, white starlight ink and one red-orange signal colour. Graphs are drawn as streams of stars, and the **3D** button turns `z = f(x, y)` into a rotatable cloud of stars. Anything you place in space (a resistor, a gate, a K-map on the notes page) **ignites**: a quick flash of light and a soft chime, then it settles. Selecting it again flashes it silently. The speaker button in the header turns the chime off.

**Day and night.** The sun/moon button in the header switches between a night look (black space, starlight ink) and a day look (warm paper, dark ink, the same red-orange signal colour). Night is the default; your choice is remembered.

## Phone and laptop use, Undo

- **Undo / Redo** buttons on the Circuits and Logic screens (also Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z). Every change is one step: placing, moving, wiring, deleting, editing a value, loading an example, clearing. Typing a value counts as one step.
- **Undo after destructive actions:** Clear all, Delete, loading an example, deleting a function on the Graph screen, deleting or clearing a Notes page, and loading a Machine Design example. Each shows a short message with an **Undo** button, so you don't have to start over. Clear all no longer asks for a second tap.
- **On a phone:**
  - The parts bar is one row: swipe it sideways to see more parts, and pull a part down onto the grid to place it (or tap it, then tap the grid).
  - The buttons (Undo, Redo, Library, Fit, Clear, examples) have their own row.
  - An arrow bar under the drawing shows or hides the answers and steps (the truth table on the Logic screen). Tap it once to show them and again to hide them; while they are shown, drag the bar to share the screen. When they are hidden the drawing takes the whole screen, and the selected part's settings stay visible under the bar.
  - Machine Design shows its inputs and results in one column.
  - Buttons and fields are larger for fingers.

## Private server (study room and projects with a friend)

Me → **Private server**: you and one friend enter the same access code and then share the study room (you see each other studying, on a break or leaving), projects with their chat, files (up to 6 MB each) and saved items, each on your own device. Your courses, timetable, tasks and other study data stay on your device.

- The first person to open it sets the code (at least 8 characters). Only its bcrypt hash is stored on the server; the code is not in the site's code.
- The server takes 2 members. If a browser's data is cleared it needs the code again; a member can free the old seat from the same card. **Change code** sets a new one.
- Without the code nothing can be read or written: the tables are closed to the browser and every call checks the code on the server (20 wrong codes in 10 minutes lock it for 10 minutes).
- It runs on Supabase: `server/private-server.sql` holds the tables and the `jsc_*` functions, `js/cloud.js` (`EC.server`) does the syncing (writes wait and are sent again when the connection comes back) and the live channel, `js/server-ui.js` the card.

## Logic circuit simulator ("Logic" screen)

Parts are in five groups (the buttons above the parts bar):

- **Gates:** IN, OUT, NOT, buffer, AND, OR, XOR, NAND, NOR, XNOR. Select a gate to give it 2, 3 or 4 inputs.
- **MUX & decoders:** MUX 2×1, 4×1, 8×1, DEMUX 1×4, decoders 2×4 and 3×8 with enable (EN is 1 when it is not wired), priority encoders 4×2 and 8×3 with a valid output V, and a BCD / hex to 7-segment decoder.
- **Arithmetic:** half adder, full adder, 4-bit adder, 4-bit adder / subtractor (M = 1 gives A − B in 2's complement) and a 4-bit magnitude comparator (A>B, A=B, A<B).
- **Flip-flops:** SR latch, D latch, D, JK, T and SR flip-flops (rising edge, outputs Q and Q'), a 4-bit register and a 4-bit shift register (both with CLR), and a 4-bit up counter with EN, CLR and carry out.
- **Clock & displays:** a clock (tap it for one edge, or press **▶ Clock** to let it tick twice a second), constants 0 and 1, a 7-segment display (one input per segment) and a hex digit display (4 inputs).

Blocks have several outputs, so a wire starts from the output pin you drag from. Gates settle first; then every flip-flop whose clock went from 0 to 1 takes its next state at the same moment, so ripple counters (each Q' clocking the next T flip-flop) and shift registers work. Clocked circuits get a **timing diagram** above the truth table; the table uses the states the flip-flops hold now. Examples: decoder 2×4, 4-bit adder, BCD → 7-segment, D and JK flip-flops, 4-bit counter, ripple counter and shift register.

Code export, the 3D view, the 74HC chips on a breadboard and the Arduino sketch take each block apart into plain 2-input gates first (adders and comparators gate by gate, the other blocks from their minimised truth tables), so these work with every combinational part. Flip-flops, latches, registers and counters are exported too: `always @(posedge clk)` in Verilog, clocked processes in VHDL, state kept between calls in C and in the Arduino sketch, flip-flops that hold their bit in the 3D view, and 74HC74 chips on the breadboard.

**Gate delays:** give the gates a delay and the timing diagram shows each output changing that much later, with the glitches (hazards) and the moments when a flip-flop's input changes too close to its clock edge.

## Matrices ("Solve → Matrices")

Add up to eight named matrices (A–H) with **+ Add matrix**, type each one as `[1,2;3,4]` and see a live preview; ✕ removes it. Then pick **which** matrix each operation works on:

- One matrix: determinant, inverse, transpose, eigenvalues, rank, trace, RREF, power `Xⁿ`.
- Two matrices (choose X and Y): `X·Y`, `X+Y`, `X−Y`, solve `X·v = Y`.
- Any expression over the named matrices, such as `det(A*C) + trace(B)`.

## Screenshots

| | |
|---|---|
| ![Calculator](screenshots/1_calc.png) | ![Function graphs](screenshots/2_graph.png) |
| ![Equation solver](screenshots/3_solve.png) | ![Logic circuit simulator](screenshots/4_logic.png) |
| ![Electric circuit solver](screenshots/5_circuits.png) | ![Engineering tools](screenshots/6_tools.png) |
| ![Notes](screenshots/7_notes.png) | ![Machine design](screenshots/8_mech.png) |
| ![3D graph](screenshots/9_graph3d.png) | ![RC transient](screenshots/10_transient.png) |
| ![BJT common emitter](screenshots/11_devices.png) | ![Component library](screenshots/12_library.png) |

## Electric circuit solver ("Circuits" screen)

Draw a circuit (resistors, voltage and current sources, dependent sources VCVS/CCVS/VCCS/CCCS, **capacitors, inductors, switches, ideal op-amps**, ground, terminals a/b) and the device solves it step by step, in the same order as the course lectures:

- **Nodal:** choose the reference node, KCL at every node, a supernode for sources between two nodes plus its KVL equation, substitution for dependent sources, standard form, solution by determinants (Cramer's rule), and a table of voltages, currents and power.
- **Mesh:** clockwise mesh currents, KVL for every mesh, a supermesh for a shared current source plus its constraint equation, solved the same way.
- **Thévenin / Norton:** v<sub>oc</sub>, i<sub>sc</sub> and R<sub>t</sub> (by reduction, by V<sub>t</sub>/I<sub>n</sub>, or with a test source when dependent sources are present), drawings of both equivalents, and maximum power transfer (R<sub>L</sub> = R<sub>t</sub>).
- **Superposition:** each source acting alone (V → short, I → open, dependent sources stay on) and the sum of the contributions.
- **Series / Parallel:** step-by-step reduction to R<sub>eq</sub>, then back with voltage division and current division. With no sources and terminals a, b it gives the equivalent **R<sub>eq</sub>, C<sub>eq</sub> or L<sub>eq</sub>** (capacitors: parallel add, series combine like parallel resistors).
- **Transient (RC / RL):** first-order circuits with a switch that opens or closes at t = 0: x(0<sup>−</sup>) from the DC circuit before the switch (C open, L short), continuity x(0<sup>+</sup>) = x(0<sup>−</sup>), x(∞) and R<sub>th</sub> from the Thévenin equivalent seen by the C or L, τ = R<sub>th</sub>C or L/R<sub>th</sub>, then x(t) = x(∞) + [x(0) − x(∞)]e<sup>−t/τ</sup>, the other quantity (i<sub>C</sub> = C dv/dt, v<sub>L</sub> = L di/dt), a plot, a table at τ … 5τ and the stored energy. A capacitor or inductor can also take a given initial value.

**Capacitors and inductors in DC:** in the DC methods they are in steady state (C = open circuit, L = short circuit); the answer card lists v, i and stored energy (½Cv², ½Li²) for each, and the current through each closed switch. Values take prefixes: `10u` = 10 µF, `5m` = 5 mH. **Op-amps** are ideal (no input current, v<sub>+</sub> = v<sub>−</sub>): Nodal writes no KCL at the output and adds the virtual-short equation; Thévenin and Superposition work with them too.

**Diodes and transistors:** diode (also Zener, Schottky, LED, photo, laser, TVS and varactor kinds), NPN/PNP BJT, N/P-channel MOSFET and JFET. The solver finds the operating point by assumed states: it guesses each device's state, solves the linear circuit, checks the conditions, and tries again until every check passes. The steps show each attempt (✓/✗).
- Diode: ON = V<sub>F</sub> source, OFF = open, Zener breakdown = V<sub>Z</sub> source.
- BJT: active = V<sub>BE</sub> + I<sub>C</sub> = β·I<sub>B</sub>; saturation = V<sub>BE</sub> + V<sub>CE(sat)</sub>; cutoff = open.
- MOSFET: square law, cutoff / saturation K(v<sub>GS</sub> − V<sub>t</sub>)² / triode.
- JFET: modelled with V<sub>t</sub> = V<sub>P</sub> and K = I<sub>DSS</sub>/V<sub>P</sub>².

With diodes only, Nodal/Mesh run on the equivalent linear circuit. With transistors, every tab shows the operating point and the node voltages. The answer card lists V<sub>D</sub>, I<sub>D</sub>, I<sub>B</sub>, I<sub>C</sub>, V<sub>CE</sub> and V<sub>DS</sub> with the region.

**Other parts:**
- Potentiometer: three pins; set the wiper % in the part.
- Ideal ammeter and voltmeter: the readings show on the drawing.
- Fuse with a rating: the card warns when it would blow.
- Sensor resistors with a value that follows a setting:
  - NTC: R₂₅·e<sup>B(1/T − 1/298.15)</sup>
  - PTC
  - RTD/PT100: R₀(1 + αT)
  - LDR: R₁₀·(lux/10)<sup>−γ</sup>
  - Thermocouple: a source of S·(T − T<sub>ref</sub>).
- Batteries, cells, lamps, motors, speakers and heaters are drawn with their own symbols.

**Component Library** (the *Library* button on the Circuits screen) holds about 520 components in 32 groups: resistors, capacitors, inductors, sources, switches, diodes, transistors, thyristors, relays, magnetic parts, transformers, motors, generators and actuators, ICs, logic gates, timing, optoelectronics, sensors, protection, industrial control, connectors, wires, audio, thermal, RF, advanced parts, PCB and test equipment.
- Search works on names and descriptions.
- Each card gives a short description, typical values and the key formula.
- About 175 cards have **Place in circuit**, which puts the part in the solver with matching values. For example, an AA cell is placed as a 1.5 V battery, a Darlington as a BJT with β = 10000, and an MCB as a 16 A fuse.
- Logic gates open the Logic simulator.
- The rest are reference cards (AC machines, transformers, thyristors, ICs, modules). Many of them have a small **calculator** built in, for example:
  - 555 astable
  - LED resistor
  - LC resonance
  - Transformer turns ratio
  - Rectifier ripple
  - Zener regulator
  - Heat sink θ<sub>sa</sub>
  - Motor current and torque
  - Synchronous speed and slip
  - Wire resistance
  - PCB trace width (IPC-2221)
  - Antenna length
  - Power-factor correction
  - ADC LSB
  - Battery life
  - LM317
  - Buck/boost duty

**Units on every answer:** every voltage, current, resistance, power, energy and time is shown with its unit (12 V, 3 A, 4.7 kΩ, 180 µJ, 30 ms), including the source equations inside the steps.

Drawing: press a part in the bar and drag it straight onto the grid (it follows your finger or mouse at once; let go to place it). Or tap a part, then tap the grid (double-tap a tool to place several). The Logic screen's gates work the same way. Drop a part on a wire to insert it there. Pins snap to nearby wires. Wire by dragging from a pin, or tap a pin and then tap where the wire goes (it keeps going from empty grid points). Open terminals are marked red, and a floating bar next to the selection rotates or deletes it. The answer card above the steps (node voltages, each element's voltage and current, V<sub>th</sub>/R<sub>th</sub>, R<sub>eq</sub>) updates live while you draw.

**Moving charge** (`js/elecflow.js`, `js/elecanim.js`): the drawing carries electrons that move with the solved current in every line, faster where more flows, and stay still where none does. Tap a switch to open or close it: capacitors charge (+ and − on their plates), lamps and LEDs light, motors turn, in slowed time with a clock. “Electrons / Current” changes what is shown, “Stop flow” hides it. In Transient and Time simulation a tap changes only the picture, elsewhere it changes the drawing.

**Time simulation** (`js/elecsim.js`): any drawing stepped through time (TR-BDF2 with Newton iterations): any number of C and L, sine / square / pulse / triangle / step sources, diodes, Zeners, BJTs (Ebers–Moll), MOSFETs, op-amps with supply rails, GBW and slew rate, repeating switches (converters) and fuses that blow. It shows the waveforms with a cursor and measures max, min, mean, RMS, ripple and frequency. A **transformer** part (ideal, or coupled coils with L₁ and k) works in the AC and time tabs. The AC tab also takes diodes and transistors: DC operating point, g_m, r_π, r_o, then the phasor solution and the gain at every node. Source transformation finishes bridges of plain resistors with Δ–Y, and Series/Parallel finds the equivalent of op-amp networks with a test current. Checked against closed forms, phasors and ngspice.

Also in the circuit solver: Δ–Y steps inside Series/Parallel (bridges reduce too), a Source transformation tab, second-order RLC transients (α, ω₀, ζ, the three damping cases) with an optional second switching instant, an AC tab (phasors, impedance and admittance, nodal and mesh, power factor, frequency response), “Check my equations” for nodal and mesh, op-amp supply rails, non-ideal meters, an exponential diode, transistor load line, sensor sweeps and a typed netlist. Code: `js/elecmore.js`, tests: `tests/elecmore.test.js, tests/elecsim.test.js`.

Every result is checked against a reference MNA solution and against power balance (ΣP = 0). Code: `js/elecsolve.js` (engine, no DOM, also runs in Node), `js/elec.js` (drawing and UI) and `js/complib.js` (component library). The F16 hardware key toggles between the logic and electric circuit screens.

Built-in examples follow the lectures: nodal (3.1 A / −1.4 A), mesh (42 V / 10 V), supermesh (shared 7 A source), Thévenin with a dependent source (v<sub>x</sub>/4), a supernode, a Wheatstone bridge, series/parallel with division, a lab circuit, DC steady state with L and C, RC discharge, RC charge, RL build-up, inverting and non-inverting op-amp amplifiers, and capacitors in series/parallel. Device examples: diode + resistor, Zener regulator, LED with its resistor, NPN common emitter, NMOS with a drain resistor, NTC divider with a voltmeter, potentiometer divider, and ammeter + voltmeter + fuse.

## Notes (handwriting)

A notebook page for a stylus or finger: pen with pressure, highlighter, stroke eraser (or the stylus eraser end), five ink colors and three sizes, undo/redo, grid, lined, dotted or plain paper, multiple pages, and export of a page as PNG. Once a stylus is used, finger touches are ignored (palm rejection). Notes are saved on the device automatically. Code: `js/notes.js`.

**From paper:** the camera button takes a photo or a picture of handwriting, turns it into pen strokes and puts them on a page, where they are read, solved, edited and erased like any other writing. Shadows, ruled paper and light writing on a dark board are handled; a long sheet goes on over several pages. The picture itself never leaves the device (the strokes found in it are read like any other strokes, see the next section). Photograph one sheet from straight above, with dark ink and clear gaps between lines. Code: `js/inkphoto.js` (ink mask, thinning, stroke following).

**Smart suggestions** (light-bulb button) use ready-made engines instead of home-grown ones:

- **Reading handwriting:** Google's handwriting recognizer (the engine behind Google Input Tools and Gboard handwriting) when the device is online, one request per line with exponents read separately. Offline, the on-device CNN in `js/ink.js` / `js/hwnet.js` (53 signs: digits, letters, Greek, √ ∫ Σ ∞; trained on MNIST, EMNIST, HASYv2 and drawn strokes) reads it instead. Fractions, roots, integrals and sums are always read on the device, because a line reader flattens them. Where the two disagree on one symbol, the device's geometric rules for − = . / × ÷ win. The reader makes mistakes, most of all with letters that look alike (r/γ, 9/g, 1/l) and joined writing: the line it read is shown in a box where you can correct it. Privacy of photos: only strokes, never the picture. Privacy: when online, the pen strokes of the lines being read (coordinates only, no page image) are sent to Google's recognizer; offline nothing leaves the device.
- **Working the maths:** [nerdamer](https://nerdamer.com) (exact solve, factor, expand, derivatives, integrals, systems), [mathsteps](https://github.com/socraticorg/mathsteps) by Socratic (step-by-step solving and simplifying) and math.js. Logic uses Quine–McCluskey. Electrical unknowns get their unit: solving `12 = I·4` gives **I = 3 A**; V → V, I → A, R → Ω, P → W (also with subscripts like V1, I_x, R_th).

What you can write:

- A **truth table** of 0/1 (X = don't care): it offers to draw the **K-map** with the groups next to your table, then the **logic circuit**, and can open it in the Logic simulator.
- A **Boolean expression** such as `F = AB' + A'B`: truth table, minimal sum of products, K-map, circuit.
- An **equation** in one unknown (linear, quadratic, cubic, roots, powers, logs, trig): `x = …` exactly and as a decimal, with the steps and a check by substitution. It can write the answer on the page.
- Two or three **equations under each other** (`2x + y = 5`, `x − y = 1`): solved as a system (matrix form, determinant, Cramer's rule).
- A **function** `y = …` / `f(x) = …`: intercept, exact roots, f′, stationary points with the f″ test, f″, end behaviour, antiderivative, and a button to plot it.
- An **expression**: simplified, expanded and factored; arithmetic is shown step by step; `d/dx(…)` and `∫ … dx` are worked out.
- **× ÷ · √ and Greek letters**, **fractions** written one over the other (also inside each other), **integrals with limits** (`∫` from 0 to 1, or to ∞, with the working and a check for divergence) and **sums** `Σ` with limits: numbers, a letter as the last value (closed form for powers), or ∞ (geometric series, ratio test, divergence). They can also be typed in the box: `∫_0^1 x^2 dx`, `Σ_(n=1)^10 n^2`, `√(x+1)=3`.
- What it read is shown in an editable box; fix a misread symbol there and everything updates.

## Machine Design ("Mech" screen)

The MSE241 machine-element topics, each with the lecture's worked examples as presets and a live step-by-step solution:

- **Power screws:** helix and friction angles, torque and effort to raise/lower (with collar friction), efficiency, self-locking; inclined plane.
- **Fits & tolerances (ISO 286):** any fit such as `30H7/p6`, giving tolerance unit, IT grades, fundamental deviations, limits, clearance/interference, fit type and a tolerance-zone diagram.
- **Surface roughness:** R<sub>a</sub> from heights, N-grade, symbol, manufacturing processes.
- **Helical springs:** stress (Wahl), deflection, stiffness, maximum load, full design with SWG wire, turns and free length, spring index.
- **Riveted joints:** tearing/shearing/crushing strength and efficiency, structural joint design (Unwin), eccentrically loaded rivet/bolt groups.
- **Bolted joints:** tightening torque, stiffness, pre-load and maximum bolt load, pressure-vessel covers, brackets tilting about an edge, Soderberg fatigue check.
- **Welded joints:** transverse and parallel fillet welds (static and fatigue), plate joints, circular welds in torsion/bending, long welds in torsion, butt welds, eccentric weld groups.

- **Stress & safety:** combined axial, bending and torsion on a round section, Mohr's circle, von Mises and Tresca factors of safety, stress concentration, choosing a material.
- **Couplings, keys and standards:** parallel keys, sleeve and flange couplings, ISO metric threads, preferred fits, GD&T position.
- **Also:** tolerance stack-up (worst case and statistical), Rz and Rq, spring buckling, surge and fatigue, screw and bolt body stress, joint separation, Goodman / Gerber / Soderberg / ASME lines. Fasteners and weld lines can be placed by tapping or dragging on the drawing.

- **Types & symbols:** 183 labelled drawings: thread forms, bolts, screws, nuts, washers, rivets and riveted joints, welds and weld symbols, springs, keys, couplings, fits. Every symbol on a drawing (pitch, lead, core diameter, throat …) is explained next to it, and each calculator shows the drawing of its own type.

- **Learn:** 14 moving experiments (nut and pitch, screw jack, ramp, fits, roughness, spring, riveted joint, eccentric group, bolted joint, fillet weld, turning shaft, hole in a plate, key, flange coupling) with sliders, the numbers worked out below, and tasks that are ticked when reached. Then the idea of the topic, how to solve each kind of problem and the usual mistakes.
- **Written questions:** 117 under the lessons, no multiple choice. They are the problems of the course sheets, tutorials and lecture examples in our own words, with the source beside each one, and extra ones where the course has none (`js/written.js`). The solution opens one step at a time or all at once, and a typed answer is checked. The course folder holds no past exam of this subject. The other subjects have 123 more, in the section on calculator screens.
- **Test me:** a quiz of words and drawings where missed questions come back, flash cards for every symbol and type, a timed exam, and a progress page. All of it is kept on the device.
- **One step at a time** in the calculators hides the answer and opens the solution step by step.

Code: `js/mechcalc.js` and `js/calc-machine.js` (engines, no DOM, run in Node), `js/mechfig.js` and `js/mechfig2.js` (drawings), `js/mechnotes.js` (the full lesson of every topic), `js/mechsheet.js` (formula summaries; `node tools/make-sheets.js` writes them to `pdf/`, run it again after a change), `js/mechlab.js` (experiments), `js/written.js` (written questions; `EXAMS` lists the past exams shown under Test me › Past exam), `js/mechstudy.js` (lessons, questions, exam builder), `js/exam.js` (exam screen, also used by Practice for all subjects), `js/mechui.js` and `js/mech.js` (screen).

## Materials, Electrical and Mechatronics calculators

Three screens built from the same worksheet (`js/sheet.js`): pick a problem, load an example, change any number, and read the worked steps, the plot and the results. **Copy as text** and **Print / PDF** are above every solution. Electrical fields accept prefixes such as `4.7k`, `20m` and `10u`.

- **Materials** (`js/calc-materials.js`, `js/calc-fracture.js`): stress and strain, elastic constants, true stress, ductility; tension test from raw readings (E, 0.2 % yield, UTS, resilience, toughness), compression, bending, shear, impact, DBTT; hardness and scale conversion; S–N, creep; unit cells, planar density, Bragg, grain size, Hall–Petch, cold work; lever rule, eutectic amounts, phase rule, cooling curves; property lookup, error and uncertainty, ultrasonic depth; fracture toughness (K, critical stress and crack, plane strain), Griffith, Paris-law life, long- and short-fibre composites; corrosion rate and life, galvanic cells (Nernst), Faraday's law, oxide films, diffusion and carburizing.
- **Electrical** (`js/calc-electric.js`): Ohm's law from any two values, dividers, Δ–Y, source transformation; phasors, impedance, resonance, AC power and power-factor correction; C and L combinations, magnetic circuits, mutual inductance, transformers.
- **Mechatronics** (`js/calc-mecha.js`): sensor scaling and linearity, Wheatstone and strain-gauge bridges, op-amp circuits, RC filters, RMS and dB; ADC codes and aliasing; first- and second-order response, mass–spring–damper, block diagrams with poles and step response; DC motor, gears, stepper, PWM, servo, differential drive, H-bridge, relay driver; timers, baud rate, Arduino pins.

- **From the course sheets** (`js/calc-course.js`): beams with any loads (reactions, V and M diagrams, stress, deflection, largest load allowed), compound sections, shafts (power, torque, hollow against solid, twist), a finite-element plate with a hole or notches, a phase-diagram reader (Cu–Ni, Pb–Sn, Cu–Ag, Mg–Pb, Fe–C) with compositions, fractions, masses and cooling path, Miller indices of planes and directions; cylinders, pumps and orifices, position from three beacons, braking distance, 555 timer, DAC, Ziegler–Nichols tuning.

## Experiments in every calculator screen
Electrical, Mechatronics, Materials, Calculus and Linear Algebra open with **Experiments**: a moving drawing, sliders, a sentence that says what is happening, tasks to reach, and the worked steps. Content: `js/livelab.js` (electrical, mechatronics) and `js/livelab2.js` (materials, calculus, linear algebra); screen: `js/labview.js`. Every experiment drives a real calculator (`use`, `vals`), so its numbers and steps are the calculator's own; “Open these values in the calculator” goes there and “See it move” comes back. On the Graph screen **Run** rolls a ball along each curve with its tangent, slope and the area from 0.

Solve, Robots, PLC and Database have an **Experiments** tab with 34 more: roots, Newton’s method, inequalities, Taylor polynomials, matrices that move the plane; seven ways to drive a robot and why it gets lost; start/stop, timers, counters, the scan cycle, PID, 4–20 mA; joins, GROUP BY, foreign keys, keys and normal forms. Content: `js/livelab3.js`. They run the same engines as the screens, and `tests/livelab.test.js` checks the database ones against real SQL.

**Written questions** stand under the experiment of each lesson and have a view of their own: 123 in Materials (the whole Fall 2024 final exam and the sheets), Linear Algebra (the final exam review), Mechatronics and Electrical (tutorials). Content: `js/written2.js`, in our own words with the source beside each one; the solution opens one step at a time or all at once. Lessons that the course sheets do not cover have a few marked “Extra question”.

A right answer in Machine Design (quiz, exam, tasks, practice) is cheered with “BRAVO JOJOO!!” (`EC.bravo` in `js/exam.js`).

## Search

The magnifier in the header (also `Ctrl+K` or `/`) searches every screen, calculator, machine-design type and library part. Code: `js/find.js`.

## How answers are written

Every step is on its own line and every fraction is stacked (`js/fracview.js`). A problem that has no solution says so; a limit of the program is named as a limit.

## Tools, solver and graph extras

- **Calc** explains an error in plain words (which units do not match, which bracket is missing) and lists the variables and functions you defined.
- **Equations with steps** (`js/eqsteps.js`): linear and quadratic equations, higher powers by whole and fractional roots, fractions, square roots, absolute values, powers with the unknown above, and logarithms. Roots are exact, values that are not allowed are listed, and every root is put back into the equation. Equations without an exact rule, such as x = cos(x), get Newton’s method written out (`js/newton.js`): the derivative, where the root is, every step and the check.
- **Solve:** when no root is found it offers a range ten times wider; Taylor series of any order up to 8 with the Lagrange remainder and a check at a chosen x.
- **Calculus** (`js/calcint.js`): the **Antiderivative** card works out an indefinite integral with every step written out — the power rule, standard forms, u-substitution, by parts (including the two-round e^(ax)·sin bx case), partial fractions (repeated quadratics too), trigonometric integrals, trigonometric, root, logarithm, exponential and half-angle substitutions, and the named special functions (erf, erfi, Si, Ci, Ei, li, Fresnel) where nothing elementary exists — and prints the rule it used, then checks the answer by differentiating it. An integral outside those rules says so rather than printing a guess. The **Numerical integration** card does the left, right and midpoint Riemann sums, the trapezoid rule and Simpson's rule with n as an input: it prints h, every partition point with f at that point, the sum put into its formula, and the result against the exact value. `integ(f, x)` in the Calculator returns the same antiderivative, and `riemann(f, x, a, b, n, left|right|mid)`, `trapz(f, x, a, b, n)` and `simpson(f, x, a, b, n)` give the sums there.
- **Tools:** signed and unsigned range and two's complement steps, 5-variable K-map (two linked maps), measured values against the calculated ones with the error, `.xlsx` export (`js/xlsx.js`), separate electrical quantities, 5-band resistors, thermal voltage at any temperature.
- **Graph:** the value under the mouse pointer (tap on a phone) and a PNG export. **Logic** and **Solve** have the same Copy / Print bar as the calculators. The keyboard button, or `?`, lists every shortcut.

## Limits

`js/limits.js` (Calculus → Limits, `lim(f, x, a)` in the calculator, and Solve → Calculus) does not read a limit off a few ordinary numbers. The function is worked out to 100 digits, or 320 where that is not enough, at points that close in on the place, and every number carries its own error, so a point whose digits have cancelled is dropped. The result is a value with its exact name (`1/6`, `π/2`, `e^(−1/2)`), `±∞`, two sides that differ, a function that keeps moving, or a plain message that the program is at its limit.

- The point can be a number, `pi/2`, `inf`, `-inf`, or one side: `0+`, `0-`.
- The steps are built apart: put the point in, factor and cancel, L’Hôpital, fastest terms, conjugate, one fraction, logarithm for `1^∞`, squeeze.
- `integ(f, x, a, b)` sends infinite limits and points without a value to the improper integrals. A tail that waves, such as `sin(x)/x`, is summed under a smooth cut-off that is moved outwards until the value settles; when it cannot be settled the program says that it is at its limit.

Tests: `node tests/limits.test.js`.

Calculus is always in radians, also when the calculator is in DEG, and the answer says so. `js/diffsteps.js` writes the working of a derivative (sum, product, quotient, chain, logarithmic) and picks the shortest form of the result that has the same values (`node tests/diffsteps.test.js`).

## Linear algebra and Practice

- **Calculus** screen (`js/calcmore.js`): first-order differential equations with steps (separable, linear with an integrating factor, Bernoulli, homogeneous, exact and nearly exact), second order with constant coefficients (undetermined coefficients with resonance, variation of parameters), starting values, Euler / Heun / midpoint / RK4 tables with the error; definite and improper integrals (infinite limits, unbounded points at the ends or inside, divergence, principal value); double and triple integrals in x-y-z, polar, cylindrical and spherical coordinates. Each closed answer is checked against the equation or a numerical value; when there is no closed form it says so and gives the number.
- **Linear algebra** (`js/linalg.js`): systems by Gauss–Jordan, back substitution or Cramer, inverse, determinant, LU, Gauss–Seidel; rank, null space, independence, coordinates, dot, cross, lengths, unit vectors, angle, projection, Gram–Schmidt; eigenvalues, diagonalization, powers, Markov chains; questions that give only the size and rank, the eigenvalues, or the determinants; matrix operations and the Hill cipher. Every row operation is written out, and rational entries stay exact fractions. Grids go up to 6 × 6 and accept a paste from a spreadsheet. **Solve** opens the same matrix or system here with its steps. `js/linmore.js` adds QR, SVD (rank, condition number, pseudo-inverse, low-rank approximation), least squares, curve fitting with R², and matrices with letters in them (determinant, inverse, Cramer, and the values of k that give no solution or infinitely many). Grids go up to 8 × 8.
- **Practice** (`js/practgen.js`, `js/practice.js`): new numbers for any calculator item, matrix problem or one of 13 circuits. The answer is marked within 2 % (prefixes such as `4.7k` work) with a hint for a wrong sign or power of ten; the worked steps open on request, and a score is kept per topic on the device. A first try is what counts.

## Mobile Robots ("Robots" screen)

Wheeled-robot kinematics from the Mobile Robots course files (Siegwart's *Mobile Robot Kinematics* and the wheeled-robot lecture). Each topic has the lecture cases as examples, a worked solution, and a top-view drawing; **▶ Drive** moves the robot along the computed path.

- **Differential drive:** ω(R + L/2) = V_R, ω(R − L/2) = V_L ⇒ v, ω, R and the ICR; straight line, spin in place, pivot; the inverse (wanted v, ω → wheel speeds, rad/s and rpm).
- **Wheel odometry:** Δs = (Δs_R + Δs_L)/2, Δθ = (Δs_R − Δs_L)/b, step by step from encoder distances or ticks.
- **Tricycle, Ackermann, car-like:** θ̇ = v sin α / d; cot θ_o − cot θ_i = d/l with both wheel angles; ẋ = u₁ cos θ, ẏ = u₁ sin θ, θ̇ = u₁ tan φ / l, φ̇ = u₂ (RK4), minimum turning radius.
- **Wheel control:** V_w = V_B + Ω × r for every wheel ⇒ steering angle β and speed, ICR.
- **Mobility:** sliding-constraint matrix C₁ for fixed and steered wheels ⇒ δ_m, δ_s, δ_M, holonomic or not; presets for differential, tricycle, car, bicycle, two-steer, omni-steer, synchro, omnidirectional, mecanum and spherical robots.
- **Omnidirectional and synchro drives.**

Code: `js/robocalc.js` (engine, no DOM, runs in Node) and `js/robo.js` (screen).

## PLC & Process Control ("PLC" screen)

From the PLC course file (PLC overview and process control):

- **Ladder logic:** write a program one rung per line (`[XIC I1 XIC I2 , XIC I3] OTE O1`), see it drawn as a ladder, and run the scan cycle (read inputs → execute → update outputs). Instructions: XIC, XIO, ONS, OTE, OTL, OTU, TON, TOF, RTO, CTU, CTD, RES, EQU/NEQ/GRT/LES/GEQ/LEQ, MOV/ADD/SUB. Allen-Bradley addresses (`I:0/1`, `T4:0.DN`) work. Inputs are switches or momentary pushbuttons; true instructions light up; timers and counters are shown live; combinational programs get their Boolean form and a truth table. Presets: the book's mixer (Fig 1-20, 1-23), the chapter problems, start/stop seal-in, latch, TON, TOF, counter, traffic light, tank level, compares.
- **On/off & PID:** a first-order process with dead time under on/off (deadband), P, PI, PD or PID control; plot of PV, SP and output with overshoot, rise and settling time, offset (P droop) and cycling.
- **Calculators:** 4–20 mA scaling, proportional band and time proportioning (Fig 14-16), heater duty cycle, memory size in bits, PLC size class.

Code: `js/plccore.js` (engine, runs in Node) and `js/plc.js` (screen).

## Database ("Database" screen)

For the database course (CS 215). One design in three forms, converted in every direction:

- **ERD:** draw in Chen notation with a mouse or a finger: entities, weak entities, relationships (also unary and ternary) with 1/N, total participation and roles, composite, multivalued and derived attributes, subclasses (disjoint/overlap, total/partial). (min, max) labels, a text form, a check of what is missing, automatic arranging, PNG and SVG.
- **Schema:** tables with keys and arrows, as boxes or in the textbook form, edited in a panel or as text. The mapping steps from ERD to tables are explained. Two sets of rules: the lecture's (foreign keys) and the lab's (a new table when a side is partial).
- **SQL:** a script for SQL Server, MySQL, Oracle or SQLite that runs on a real engine in the browser, offline. Queries, errors in plain words, sample rows for any design, practice questions checked by their result, CSV and `.sql` files. Rows are kept when tables or columns are renamed, moved, added or removed. T-SQL, MySQL and Oracle spellings (`TOP`, `MINUS`, `ALL/ANY`, `DUAL`, `+` for text …) are translated for the engine; procedures, triggers and permissions are not run.
- **Algebra:** relational algebra with every operator of the course, the result of each step, the query tree, algebra → SQL and SQL → algebra.
- **Normalize:** keys, closure, minimal cover, 1NF to BCNF step by step with lost dependencies, or start from a pasted table. The result goes to Schema and SQL with its rows.

Pull a line from any edge of a shape to connect it: entity to entity makes a relationship, entity to relationship one more side, an attribute moves to another owner, and empty paper asks what to put there. In Schema, pulling from the side of a table or column to another table makes a foreign key. *Clear all* empties the open form, with undo.

The SQL editor works like Visual Studio: suggestions from the tables (JOIN conditions from the foreign keys, values from the data), closed brackets and quotes (`<` writes `<>`, and the next key keeps or drops the `>`), errors underlined while typing with quick fixes, hover and function help, folding, find and replace, several cursors, formatting and the same keys (*Keys* lists them). Typed letters light up and deleted ones burn away; both are off when the system asks for less motion.

A form you did not edit follows the newest one. A form you edited is replaced only when you ask, and undo brings it back.

Code: `js/dbcore.js` (models, SQL reader, conversions, layout, normalization), `js/dbrun.js` (running SQL, algebra), `js/dbdata.js` (examples), `js/sqlsense.js` (suggestions, help, formatting), `js/codeedit.js` (editor on CodeMirror), `js/db.js` (screen).

## Coding ("Coding" screen)

Python, JavaScript, web pages, C, C++, Java and C#, with files, projects, examples, suggestions, live errors and formatting in the same editor as the Database screen. SQL, MATLAB and Arduino are one tap away in the same row.

| Language | Runs | How |
|---|---|---|
| Python (numpy, scipy, sympy, pandas, matplotlib) | on the device | Pyodide 0.29.4, fetched from jsDelivr the first time, nothing in the repo |
| JavaScript | on the device | a worker |
| Web (HTML, CSS, JS) | on the device | a sandboxed frame with its console |
| C, C++ | on the device | clang (YoWASP) as WebAssembly, about 22 MB from jsDelivr the first time, checked by SHA-256 and kept in the browser; `js/codecc.js`. By choice (tap “on this device”) on godbolt.org |
| Java, C# | on godbolt.org | the public Compiler Explorer API; no server or key of ours |

**The terminal** (`js/codeterm.js`)

- A program asks and the answer is typed at the end of its line. Several pasted lines answer several questions; Ctrl+D ends the input, Ctrl+C stops the program.
- It knows colours, moving the cursor and clearing the screen, so games that redraw work: `system("cls")`, `gotoxy`, `SetConsoleTextAttribute`, `_kbhit`, `_getch`, `Sleep`, `Beep` in C and C++ (our own `conio.h` and `windows.h`), `os.system`, `msvcrt`, `colorama`, `termcolor` and `keyboard` in Python. Phones get keys on the screen.
- Programs copied from a book or an exam run as they are printed. Missing `#include <iostream>` and `using namespace std;` are put in front, and curved quotes, long dashes and arrows from Word become what was typed. What old Visual C++ allowed is allowed (`x++` when the class only has `operator++()`, a loop variable after its `for`, a nameless value for `CTest &S`, `cin >> p` into a `char *`), and a warning says so each time.
- Memory shows what Visual C++ shows in Debug: -842150451 (new, never filled), -572662307 (deleted), -33686019 (past the end), -858993460 (variable never set). After the program ends, a line says what such a number means; in a trace it is the “?”. Deleting twice, a wrong `delete` and writing past the end are named, and using a NULL pointer stops the program with a message.
- A game screen of 80 columns (`char X[24][80]`) is fitted to the panel, and codes such as 205, 186, 201 and 1 are drawn as on the Windows console.
- Waiting needs JSPI (Chrome and Edge 137 or later). In other browsers the program is run again up to the question, with the same random numbers and without printing twice; games that watch the keyboard while they move cannot run there, and they say so.
- Java and C# on godbolt.org cannot wait either: a small class goes along that ends the program when its input is used up; the answer is added and it is run again (`live` in `js/coderun.js`).
- Files that a C or C++ program writes join the project. No threads, no network, no windows: SFML, SDL, raylib, pygame and tkinter need a real window.
- `void main()` is compiled as `int main()`.

**Open** takes files or a whole `.zip` (also dropped on the screen). The file with `main` becomes the main file of a new project; folders are flattened, build output is left out, and old Arabic encodings are read.

**Working in it**

- Examples open as a look only. An example becomes a project with its first change; **New** asks for a name.
- **Format** (`js/codefmt.js`) sets spaces, one statement a line and the indentation. Before the text is replaced, its marks, words, strings and comments are compared with the old text; if one differs, nothing changes. When there is nothing to do, or a Python line has an indentation that fits nothing, it says so.
- The bar under the editor and the one over the output both say what the program is doing. After a change, the output is marked “from the last run”.

**Safety**

- Python, JavaScript, C and C++ run in a worker inside `<iframe sandbox="allow-scripts">`: no origin, so no storage, cookies, accounts or page. Its own rules (CSP) close the network, except the folder of the Python runtime.
- Web pages run in a second frame like it, with no network, forms, pop-ups or way to move the page.
- Output is always written as text. Messages from the frames are checked by source, type and length.
- Stop ends any loop; a program also ends after 120 seconds or 200 000 characters.
- A program goes to godbolt.org only after the user agreed once, without cookies, account or referrer. Lines that look like keys or passwords bring a warning first. There is a pause between runs and a limit of 20 a minute, and a limit on size both ways.
- File names, stored projects and backups are rebuilt field by field when they are read.
- `index.html` sets a Content-Security-Policy for the whole site (from a script, so loading stays fast): scripts, connections and frames only from the places it uses. **A new outside service must be added there.**

Known limit: a web page with an endless loop can hold up the tab in browsers that do not give sandboxed frames their own process. Work is saved before every run.

Files: `js/coderun.js` (languages, requests, replies, limits; no DOM), `js/codebox.js` (the box), `js/codecc.js` (the C and C++ compiler, its headers and the machine that runs its programs), `js/codeterm.js` (the terminal), `vendor/cxx` (libc++ with exceptions), `js/codelang.js` (what the editor knows), `js/codefmt.js` (Format), `js/codedata.js` (examples), `js/code.js` (screen). Tests: `node tests/coding.test.js`, `node tests/codeterm.test.js`, `python3 tests/ui_test.py coding terminal`.

## Developer tools ("Dev" screen)

- **Programmer calculator:** 8/16/32/64-bit, signed or unsigned, C operator precedence (`~ ! ** * / % + - << >> >>> & ^ |`), `0x`, `0b`, `0o` and `'A'` literals, and `rol`, `ror`, `popcnt`, `clz`, `ctz`, `bswap`, `rev`, `parity`, `bit`, `set`, `clr`, `tog`. Results in hex, decimal (signed and unsigned), octal, binary, bytes in both byte orders and ASCII. A bit grid you can tap to flip bits, plus warnings when a literal is too wide or the arithmetic overflows.
- **IEEE 754:** half, single and double precision. A coloured sign/exponent/fraction strip you can tap, the class (normal, subnormal, zero, ∞, NaN), the exact stored decimal, the exact error against what you typed, ULP, next up/down and the format limits. Also **Q format** (Qm.n / UQm.n) both ways, with rounding and saturation.
- **Encode:** Base64 and Base64URL, URL encoding, hex bytes ⇄ text, HTML escaping, Unicode code points (UTF-8, UTF-16, escapes), a hex dump and an ASCII table.
- **Checksums:** 12 CRCs, each with its check value (CRC-8, MAXIM, AUTOSAR, MODBUS, ARC, CCITT-FALSE, XMODEM, KERMIT, USB, CRC-32, CRC-32C, MPEG-2), Adler-32, Fletcher-16, 8-bit sum, XOR, LRC, the internet checksum (RFC 1071), MD5, SHA-1 and SHA-256. Input is text or hex bytes. There is also a custom CRC with any polynomial, init, RefIn/RefOut and XorOut.
- **Embedded:**
  - **ADC/DAC:** LSB, codes and SNR.
  - **Divider for an ADC input:** picks E12/E24/E96 values and checks source impedance and over-voltage clamp current.
  - **Timer / PWM:** AVR Timer0/1/2, STM32 16- and 32-bit, PIC Timer2. Gives the prescaler, TOP/ARR, compare value, error, resolution and ready-to-paste register code.
  - **UART baud:** UBRR, BRR, SPBRG and TH1, with the error and a table of common baud rates.
  - **LED resistor**, and **I²C pull-up** range (NXP UM10204).
- **Expression → code:** functions and equations become Python, C, MATLAB/Octave or JavaScript. An equation also gets a Newton solver (`fzero` in MATLAB).

**Export buttons on the other screens:**
- **Logic → Code:** Verilog with a testbench, VHDL, or C with a truth-table `main()`. Either gate by gate or as a minimised sum of products.
- **K-map → Code**, **Solve → Code** and **Graph → Code** work the same way.
- **Circuits → SPICE:** an ngspice/LTspice netlist, including dependent sources, op-amps, diodes, BJTs and MOSFETs.

Code: `js/devcalc.js` (engine, no DOM, runs in Node) and `js/dev.js` (screen and export window). The tests compile the exported code with gcc, iverilog and ghdl, and run the netlists in ngspice.

## Lab ("Lab" screen, MATLAB-style)

A MATLAB-like workspace that runs on the device, offline. It is **not MATLAB** and does not include all of it (MATLAB has thousands of functions, 100+ toolboxes, Simulink and App Designer). It covers the parts engineering students use most, with MATLAB's syntax and display.

- **Screen:** editor with several `.m` files (syntax colours, line numbers, `%%` sections, Tab/Shift+Tab indent, Ctrl+/ comment), Command Window (history with ↑/↓, Tab completion, red errors), Figures (subplots, PNG export, drag to rotate 3-D plots, cursor read-out) and Workspace (name, value, size, class). On a phone these are four tabs. Keys: F5 run file, Ctrl+Enter run section, F9 run selection. Open/Download `.m` files. 12 examples.
- **Engine:** code runs in a Web Worker, so an endless loop never freezes the page and **Stop** ends it. Code that calls `input()` runs on the page with a prompt, and the workspace moves with it.
- **Language:** matrices and column-major indexing, `end`, ranges, logical indexing, deletion and growth, implicit expansion, complex numbers, integer types with saturation, `if/elseif/else`, `for`, `while`, `switch` (cell cases), `try/catch` with identifiers, `break/continue/return`, function files with local functions (private to the file, handles to them work), nested and anonymous functions with captured variables, `varargin/varargout`, `nargin/nargout`, `global`, `persistent`, scripts, command syntax (`hold on`), cells, structs and struct arrays, dynamic fields, char arrays and `"string"` arrays.
- **Numerics:** elementary and special functions (`gamma`, `erf`, `erfinv`, `beta`, `legendre`…), linear algebra (`\`, `inv`, `det`, `lu`, `qr`, `chol`, `eig`, `svd`, `rank`, `null`, `orth`, `pinv`, `norm`, `cond`, `expm`, `logm`, `sqrtm`, `rref`, `kron`), polynomials (`roots`, `poly`, `polyfit`, `polyval`, `conv`, `deconv`, `residue`), interpolation (`interp1` all methods, `spline`, `pchip`, `interp2`), integration (`integral`, `integral2/3`, `quad`, `trapz`, `cumtrapz`), solvers (`fzero`, `fminbnd`, `fminsearch`, `fsolve`, `lsqcurvefit`, `lsqnonlin`), ODEs (`ode45`, `ode23` with events and `deval`), FFT (`fft`, `ifft`, `fft2`, `fftshift`), filters (`filter`, `conv2`, `butter`, `freqz`), statistics, sets, sorting, `accumarray`, `histcounts`, and MATLAB's random generator (Mersenne Twister: `rng default; rand` gives 0.8147 like MATLAB).
- **Text and data:** `sprintf/fprintf` with format recycling, `num2str`, `mat2str`, `regexp/regexprep`, `strsplit/strjoin/split/join`, `cellfun/arrayfun/structfun`, `struct`, `fieldnames`, `eval`, `feval`, `who/whos`, `tic/toc`, `error/MException/warning/assert`, `help`.
- **Plots:** `plot`, `plot3`, `semilogx/y`, `loglog`, `polarplot`, `fplot`, `fimplicit`, `scatter/scatter3`, `bar/barh` (grouped, stacked), `histogram`, `stem`, `stairs`, `area`, `fill/patch`, `pie`, `errorbar`, `quiver`, `xline/yline`, `surf`, `mesh`, `surfc`, `pcolor`, `fsurf`, `contour`, `contourf`, `contour3`, `imagesc`, `peaks`, `text`; `subplot`, `tiledlayout`, `hold`, `legend`, `grid`, `axis`, `xlim/ylim`, `view`, `colormap` (parula, jet, turbo, hot, viridis…), `colorbar`, `shading`, `figure/close/clf`, `saveas`.
- **Symbolic (Symbolic Math Toolbox subset, on nerdamer):** `syms`, `diff`, `int` (definite and indefinite), `solve` (equations and systems), `simplify`, `expand`, `factor`, `subs`, `limit`, `taylor`, `laplace`, `ilaplace`, `partfrac`, `dsolve`, `symsum`, `vpa`, `latex`, `pretty`, symbolic matrices (`det`, `inv`, `eig`), `matlabFunction`, `sym2poly`/`poly2sym`. Unknown and symbolic functions work: `syms y(t)`, `diff(y,t,2)`, `y(0)`, `f(x) = x^2`. `dsolve` handles linear equations with constant coefficients of any order (also with letters up to order 2), first-order linear, Bernoulli, separable and homogeneous equations, Cauchy–Euler, and linear systems, with conditions at any points; each solution is put back into its equation before it is shown, and an equation it cannot solve says so.
- **Control (Control System Toolbox subset):** `tf`, `zpk`, `ss`, `pid`, `series`, `parallel`, `feedback`, `minreal`, `pole`, `zero`, `dcgain`, `damp`, `c2d`, `step`, `impulse`, `lsim`, `stepinfo`, `bode`, `margin`, `allmargin`, `nyquist`, `nichols`, `pzmap`, `rlocus`.
- **Not included:** Simulink, App Designer/GUIs, `classdef`, other toolboxes, file and network I/O, N-D arrays.

Code: `js/ml.js` (lexer, parser, interpreter, display), `js/ml-num.js` (numerics), `js/ml-more.js` (text, cells, structs, strings, errors, workspace), `js/ml-plot.js` (figure model), `js/ml-sym.js` (symbolic), `js/ml-ode.js` (`dsolve`), `js/ml-ctrl.js` (control), `js/ml-host.js` and `js/ml-worker.js` (running), `js/lab-fig.js` (figure drawing) and `js/lab.js` (screen). The engine has no DOM and runs in Node; the tests compare 216 expressions with GNU Octave.

## Arduino simulator ("Arduino" screen)

Write an Arduino sketch, press **Run**, and watch it work on a 3D bench: an Arduino Uno, a breadboard and the parts, with wires drawn from each part to the pins it uses. What the code writes shows up on the parts: LEDs light (PWM dims them), the LCD and OLED show the text and drawings, the servo turns, the NeoPixels change colour, the 7-segment digit counts, the buzzer plays (🔊 button). Inputs come back to the code: click the push button, the keypad keys, the slide switch or the PIR sensor; drag the potentiometer knob; set the light, temperature, humidity and distance with sliders. The Serial Monitor shows `Serial.print` output and sends text to the board.

- **Compiler (`js/ino-cc.js`):** a C/C++ compiler for the Arduino language, written for this site. It reads the sketch (preprocessor with `#define`, function macros, `#if/#ifdef`), checks it and turns it into JavaScript that runs here. Types are the Uno's: `int` is 16 bits, `long` 32, `char` 8 (signed), `float` and `double` are the same, so overflow (`32767 + 1 = -32768`), integer division and `unsigned` wrap-around behave as on the board. Errors look like the Arduino IDE's (`expected ';' before '}'`, `'x' was not declared in this scope`) and point to the line.
- **Language:** all operators and statements (`for`, range-`for`, `while`, `do`, `switch`, `break/continue`, `?:`), functions with overloads, default and reference (`&`) parameters, recursion, `static` locals, arrays (also 2D, `sizeof`), pointers (to numbers, structs, objects, functions and pointers, with arithmetic), `new`/`delete`, `struct` and your own `class` (constructors, destructors, inheritance, `virtual`, operators, `static` members, `friend`), function and class templates, lambdas, `enum` and `enum class`, `typedef`, `const`, `String` (all common methods), char arrays with `strcpy/strcat/strcmp/strlen`, `sprintf` (no `%f`, as on the AVR), `dtostrf`, `itoa`, `atoi`, `F()`, `PROGMEM`.
- **Arduino functions:** `pinMode`, `digitalRead/Write`, `analogRead/Write` (PWM pins 3 5 6 9 10 11), `delay`, `delayMicroseconds`, `millis`, `micros`, `pulseIn`, `tone/noTone`, `shiftOut/In`, `attachInterrupt` (pins 2 and 3), `map`, `constrain`, `random`, math and bit functions.
- **Libraries:** `Serial` (print in all bases, `read`, `available`, `parseInt`, `parseFloat`, `readString(Until)`), `LiquidCrystal`, `LiquidCrystal_I2C` (16×2 and 20×4, custom characters, scrolling, cursor), `Adafruit_SSD1306` (OLED 128×64: text, pixels, lines, rectangles, circles, triangles, bitmaps), `Servo`, `Adafruit_NeoPixel` (`Color`, `ColorHSV`, brightness), `DHT` (DHT11/22), `Keypad`, `EEPROM` (`read/write/update/get/put`, also whole structs), `Wire`, `SPI`, `SD` (a memory card kept in memory), `SoftwareSerial`, `Stepper`, `AccelStepper`, `NewPing`, `RTClib`, `TimerOne`. Port registers (`PORTB`, `DDRD`, `PIND`…) work.
- **Timing:** the board runs on its own clock in microseconds: `delay(1000)` is one second, a busy loop takes time, a slow baud rate slows `Serial.print` down once its 64-byte buffer is full. An endless loop never freezes the page.
- **Parts:** LED, RGB LED, push button, slide switch, potentiometer, light sensor (LDR), TMP36, PIR, buzzer, servo, LCD 16×2, LCD I2C, OLED, NeoPixel ring/strip, ultrasonic HC-SR04, DHT22, 7-segment digit, keypad 4×4. Click a part to choose its pins; drag it to move it. If the code creates an LCD, OLED, NeoPixel, DHT, keypad or servo that the bench lacks, the part is added with the code's pins.
- **Bench:** drag to turn the view, Shift-drag or two fingers to move it, wheel or pinch to zoom; **3D/Top** switches to a top view. 16 examples (blink, LCD, weather station, OLED animation, button, PWM, servo, ultrasonic, NeoPixel rainbow, traffic light, keypad lock, Serial calculator, 7-segment, melody, RGB fade, PIR alarm). The code and bench are saved on the device; **⬇ .ino** downloads the sketch for the Arduino IDE.
- **Parts bar:** every part is shown as a small 3D picture. Press one and drag it onto the bench (it follows the pointer as a see-through model), or tap it to add it in a free spot. 33 parts: LED, RGB LED, LED bar graph (10), push button, slide switch, potentiometer, slide potentiometer, joystick (X, Y, SW), light, temperature, PIR, IR obstacle, gas (MQ-2), soil moisture and ultrasonic sensors, DHT11/22, buzzer, servo, DC motor (spins with the PWM duty), relay module, LCD 16×2 (parallel and I2C), OLED, NeoPixel ring, 7-segment, 4×4 keypad, 74HC595 shift register (`shiftOut` then a latch pulse shows the byte on Q0–Q7), 74HC logic-gate chips (08 AND, 32 OR, 00 NAND, 02 NOR, 86 XOR, 04 NOT: the output pin follows the levels on its inputs), and a resistor with its colour bands, capacitor, diode and NPN transistor (with hand-made wires the resistor, diode and transistor work as levels; currents are worked out in the Circuits screen, and the resistor and capacitor send their values to the Calculator).
- **Pins:** every part shows the name of each pin and the Arduino pin it is wired to (for example `RS D12`, `GND`, `VCC`); the LCD has its 16 header names printed, the 74HC chips their pin numbers 1–14 with names. A pin can be set to "—" (not connected).
- **Code:** the code is hidden so the bench has the room. Click the Arduino board, the `</> Code` arrow that points out of it, or the **</> Code** button to open the editor; a compile error opens it at once.
- **Serial Plotter and Lab:** the Plotter tab draws every number printed on a line (several numbers on one line give one curve each). **→ Lab** sends the numbers to the Lab as a matrix `serial` and plots it there.
- **From the Logic screen:** the **3D** button shows the logic drawing as a 3D board: gates extruded from the same outlines, the inputs as switches you click, the outputs as LEDs, and wires along the same paths that glow when they carry a 1. **→ Arduino** (or **Build on Arduino** in the 3D view) writes a sketch from the circuit (one `bool` line per gate, inputs on D2…, outputs after them), puts a slide switch for each input and an LED for each output on the bench, and runs it; the Serial Monitor prints a truth-table line each time a switch changes.
- **Undo, Redo, Delete:** every change of the bench (adding, moving, turning or deleting a part, a wire, a breadboard setting, an example) can be undone and redone (also Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y); flipping a switch or turning a knob is not a step. **Delete** (or the Delete key) removes the selected part or wire. **Logic → chips** builds the circuit drawn on the Logic screen with 74HC chips.
- **Breadboard:** the **Breadboard** button picks the size (none, mini 170, half 400, full 830, two boards side by side), the colour (white, black, blue, red, green), rails cut in the middle or not, and the wire look (arched or flat in steps). Every hole is real: 2.54 mm apart, a–e and f–j joined in fives across each column, the + and − rails along the sides; hover a hole to see its name (`c12`, `tp5`).
- **Wires by hand:** set **Connections** to "My wires", or simply press a hole, an Arduino header pin or a part's pin and drag to another one: a wire is laid there (red to 5 V, black to GND, a colour of your choice otherwise). Click a wire to change its colour or delete it (Delete key). The simulator then follows the wires, not the pin list: it joins the strips, rails and pins into nets, passes levels through resistors (one from 5 V or GND to an input is a pull-up or pull-down) and one way through diodes, lets an NPN transistor switch the ground side of an LED, motor, buzzer or relay (PWM too), finds what each part is really wired to (or tells you "Not powered: wire GND → GND"), and runs the 74HC chips on their own, so a circuit with no Arduino code works. **Faults** are named in red on the bench: 5 V or 3.3 V shorted to GND (everything goes dark), an output pin tied to the supply it fights, two outputs joined, a diode or an unloaded transistor across the supply, an electrolytic capacitor the wrong way round. "Wires from the pin list" turns the automatic wiring into wires you can move.
- **Logic → breadboard (chips only, no Arduino):** **→ Breadboard** on the Logic screen (or **Build on breadboard** in its 3D view) draws the circuit as a real wiring guide on a breadboard seen from above: an MB102 power module feeding both pairs of rails, a DIP switch with a 10 kΩ pull-down for every input, the gates packed into 74HC chips (AND 74HC08, OR 74HC32, XOR 74HC86, NAND 74HC00, NOR 74HC02, NOT 74HC04; XNOR is an XOR and a NOT), and an LED with 330 Ω for every output. The guide goes step by step: what you need, power module, DIP switch, pull-downs, switch wires, each chip with its pin 14/pin 7 power, each signal's wires (labelled with the signal's name, each wire hopping from row to row), each LED, then the test. **Next**/**Back** add one step at a time, mark its holes and scroll to them; **Show all** shows everything. Click the DIP switches to flip the inputs: the LEDs and the truth table follow. The guide checks its own wiring: it builds the nets from the holes and wires, works the chips out from them and compares every line with the drawing's truth table. **3D** puts the same chips on the 3D bench, powered by an MB102 module with no Arduino.
- **Not included:** unions, exceptions, multiple inheritance, the STL, pointers to member functions, `ISR()` vectors, `goto`, and libraries other than those above. This is a simulator of the Arduino language and libraries, not of the AVR chip: to run the exact machine code, see "Exact AVR simulation" in `BACKEND.md`.

Code: `js/ino-cc.js` (compiler), `js/ino-rt.js` (Uno runtime, libraries, 5×7 font), `js/sim3d.js` (screen, 3D bench with three.js from `vendor/three-sim.min.js`, loaded only when the screen opens). The compiler and runtime have no DOM and run in Node.

## Tests

```
node tests/calcint.test.js # antiderivatives against their textbook answers and by differentiating them back; every numerical rule against values worked out by hand
node tests/calcmore.test.js # differential equations against Runge–Kutta, improper and multiple integrals against known values (add 1, 2 or 3 to run a third)
node tests/eqsteps.test.js # equations with steps: exact roots, refused roots, 300 random polynomials
node tests/textbook.test.js # 302 answers from course sheets and textbooks
node tests/course.test.js # beams, shafts, phase diagrams, Miller indices, fluid power, navigation
node tests/newton.test.js     # Newton's steps and the integrals with roots of tan, 1 ± cos, 1 ± sin and quotients
node tests/elecflow.test.js  # moving charge: lines, currents, switches, charge kept on capacitors
node tests/livelab.test.js   # experiments of the other screens at random slider positions
node tests/mechlearn.test.js # experiments against the calculators, lessons, questions, exam builder
node tests/mechnotes.test.js # full lessons, formula summaries and their PDF files
node tests/mechfig.test.js # machine-design drawings and their symbol tables
node tests/ineq.test.js   # inequalities and general trigonometric solutions
node tests/linalg.test.js # matrices against their definitions, and Practice marking
node tests/calcs.test.js  # materials, electrical, mechatronics and machine calculators
node tests/mech.test.js   # machine design vs. the lecture answers (163 checks)
node tests/robo.test.js   # mobile-robot kinematics vs. hand formulas: drives, odometry, Ackermann, car model (non-holonomic constraint), δm/δs/δM of 12 robots (85 checks)
node tests/plc.test.js    # PLC: book figures and problems as truth tables, every instruction, scan order, traffic light, P offset, PI/PID, 4–20 mA, Fig 14-16 (48 checks)
node tests/code.test.js   # Arduino and MATLAB editors: suggestions, function help, error places and fixes, indentation of every example
node tests/db.test.js     # database: every example ERD ⇄ schema ⇄ SQL in 4 dialects and run, errors, algebra = its SQL, 300 random normalizations (848 checks)
python3 tests/ui_test.py db   # one part of the UI tests: paper, desktop, bench, logic, wiring, screens, sheets, db, study or phones (they can run side by side)
node tests/elec.test.js   # 600 random circuits: KCL/KVL, nodal = mesh = MNA, superposition, Thévenin; 340 diode/Zener/BJT/MOSFET/pot/NTC/meter circuits vs. hand formulas
node tests/study.test.js  # study engine: XP rules, levels and ranks, tasks, spaced review, readiness, grades, attendance, streak, focus timer (85 checks)
node tests/ttimport.test.js  # timetable import on OCR text of real lecture/exam timetables and a Google Calendar week, paste, CSV, HTML, .ics, grid tables, merged day cells, right-to-left grids, cell borders, PDF text, exam lists in the shapes real universities publish and common OCR slips (80 checks)
node tests/fracview.test.js  # stacked fractions: which "/" are drawn as top over bottom, units such as m/s stay inline
node tests/ink.test.js    # handwriting reader on synthetic handwriting: lines, truth tables, fractions, roots, integrals, sums, Greek + equation/function solvers
node tests/inkphoto.test.js # photos of handwriting: uneven light, thick pen, ruled paper, dark board, small writing (75 pictures)
node tests/reco.test.js   # suggestions engine: ~800 random equations, systems, Boolean expressions, f′ and ∫, each checked independently
node tests/dev.test.js    # developer tools: programmer, IEEE 754 (2000 random half floats), CRC check values, MD5/SHA vs. Node crypto, timers/UART/I²C;
                          # exported C/JS/Python checked against math.js, logic exported to C (gcc), Verilog (iverilog) and VHDL (ghdl), SPICE vs. ngspice when installed
node tests/logicseq.test.js # flip-flop export: Verilog (iverilog), VHDL (ghdl) and C (gcc) against the simulator, 74HC74 wiring, gate delays and glitches
node tests/inocpp.test.js # classes, pointers, templates, lambdas: 18 programs give the same output as g++; libraries, ports, SPI, SD
node tests/ino.test.js    # Arduino: AVR integer sizes, operators, functions, arrays, structs, String, sprintf, Serial in/out, time, pins, LCD/OLED/servo/
                          # NeoPixel/DHT/keypad/EEPROM, interrupts, error messages, and every example of the simulator (190 checks)
node tests/ml.test.js     # Lab: language, numerics, strings, symbolic, control, figures and the worker host (469 checks; every dsolve answer against its own Runge–Kutta run); 216 expressions compared with GNU Octave when installed
python3 tests/ui_test.py  # the whole site in a real browser (Playwright): every screen on a laptop, iPhone 13, Pixel 7, iPhone SE and a phone held sideways;
                          # answers, undo/redo, library, themes, contrast, keyboard, nothing hidden under the bottom bar (BASE_URL=… to test the live site);
                          # study system on a fresh device: sign-up and character, task XP, courses, attendance, timer after a reload, undo, room, projects
```

## Folders

| Folder | Contents |
|---|---|
| `js/` | App code |
| `vendor/` | math.js, three.js, nerdamer, mathsteps (bundled so the device works offline; see `vendor/README.md`) |
| `pi/` | Raspberry Pi kiosk setup script |
| `assembly/` | Interactive 3D assembly guide |
| `concept/` | Product concept renders |
| `screenshots/` | App screenshots |
