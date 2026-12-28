/* Component Library: every listed component with a short description, typical values and its key formula.
   Parts the circuit solver can simulate carry a placement ("Place in circuit"); some carry a small calculator.
   Data lines:  Name | description | placement (type key=value …) | calculator key      '# Category' starts a group. */
(function(){
'use strict';
const DATA = `
# Resistors
Fixed Resistor | Fixed value, E12/E24 series, 1–5 % tolerance, 1/8–1 W. V = I·R, P = I²R = V²/R. | R val=1k | ohm
Variable Resistor | Resistance set by a knob or slider; two-terminal use of a pot. | R look=var val=10k | ohm
Potentiometer | Three terminals: track a–b plus a wiper w. V_w = V_ab·(R_wb / R_track). Set the wiper % in the part. | POT val=10k | div
Rheostat | High-power variable resistor in series to set a current (two terminals of a pot). | POT val=100 lab0=RH | ohm
Trimmer Resistor | Small PCB pot set once with a screwdriver (calibration). | POT val=10k lab0=TR | div
SMD Resistor | Surface-mount chip (0402, 0603, 0805, 1206). Code 103 = 10·10³ = 10 kΩ; 4R7 = 4.7 Ω. | R val=10k | ohm
Carbon Film Resistor | General purpose, ±5 %, tempco ≈ −250…−800 ppm/°C, cheap. | R val=1k | ohm
Metal Film Resistor | ±1 % or better, low noise, tempco ≈ ±50 ppm/°C. | R val=1k | ohm
Wire Wound Resistor | Resistance wire on a ceramic former: high power (5–50 W), low value, slightly inductive. R = ρL/A. | R val=10 | wire
Ceramic Resistor | Cement/ceramic-encased power resistor, 5–20 W, for dumping and inrush loads. | R val=22 | ohm
Power Resistor | Rated ≥ 2 W; check P = I²R against the rating and derate with temperature. | R val=10 | ohm
Precision Resistor | ±0.01–0.1 %, tempco ≤ 10 ppm/°C, for references and measurement. | R val=10k | ohm
Shunt Resistor | Very low value in series with the load to measure current: I = V_shunt / R_shunt. | R val=0.01 lab0=Rsh | ohm
Fusible Resistor | Low-value resistor that opens safely on overload (resistor + fuse in one). | R val=10 | ohm
Thermistor | Resistance changes strongly with temperature (NTC falls, PTC rises). Set T in the part. | R look=therm model=ntc val=10k B=3950 T=25 lab0=RT | ntc
NTC Resistor | R(T) = R₂₅·e^(B(1/T − 1/298.15)), B ≈ 3000–4500 K. Inrush limiting and sensing. | R look=therm model=ntc val=10k B=3950 T=25 lab0=RT | ntc
PTC Resistor | Resistance rises with temperature (resettable protection, self-regulating heaters). Model: R = R₂₅·e^(k(T−25)). | R look=therm model=ptc val=100 T=25 lab0=RT |
LDR (Photoresistor) | CdS cell: R = R₁₀·(E/10 lx)^(−γ), ≈ 1 MΩ dark, ≈ 1 kΩ bright. Set the light level in the part. | R look=ldr model=ldr val=10k lux=10 lab0=LDR |
Varistor | Voltage-dependent resistor (MOV): very high R below V_varistor, clamps surges above it. Shown as a resistor in DC. | R look=vdr val=1M lab0=RV |
Humistor | Humidity-dependent resistor; R falls as relative humidity rises (log-like curve). | R look=var val=100k lab0=RH |
Force Sensitive Resistor (FSR) | Polymer film: R falls from > 1 MΩ (no touch) to ≈ 1 kΩ under force; roughly R ∝ 1/F. | R look=var val=10k lab0=FSR | div
Digital Potentiometer | IC pot set over I²C/SPI: R_wb = R_AB·D/2ⁿ (n = 7, 8 or 10 bits). | POT val=10k lab0=DP | div
# Capacitors
Ceramic Capacitor | MLCC/disc, 1 pF–100 µF, non-polar; C0G stable, X7R/Y5V lose C with voltage and temperature. Q = C·V. | C val=100n | xc
Electrolytic Capacitor | Polarised, 1 µF–100 mF, large C, higher ESR; mind polarity and voltage rating. | C look=pol val=100u | xc
Aluminum Capacitor | Aluminium electrolytic: wet electrolyte, polarised, life halves every +10 °C. | C look=pol val=470u | xc
Tantalum Capacitor | Polarised, small and stable, low ESR; can fail short if over-voltaged — derate 50 %. | C look=pol val=10u | xc
Film Capacitor | Plastic film dielectric, non-polar, low loss, self-healing; filters and snubbers. | C val=1u | xc
Polyester Capacitor | PET film, cheap general-purpose coupling/decoupling, 1 nF–10 µF. | C val=100n | xc
Polypropylene Capacitor | PP film: very low loss, used in audio, pulse and AC motor circuits. | C val=470n | xc
Mica Capacitor | Silver mica: very stable, pF range, RF tuned circuits. | C val=100p | lc
Paper Capacitor | Older oil/paper dielectric; replaced by film types. | C val=100n | xc
Glass Capacitor | Glass dielectric: extremely stable and radiation-hard, pF range. | C val=10p | xc
Variable Capacitor | Air-gap or plastic tuning capacitor, e.g. 10–365 pF, for radio tuning: f = 1/(2π√LC). | C look=var val=365p | lc
Trimmer Capacitor | Small adjustable capacitor set once (oscillator/filter trim). | C look=var val=30p | lc
Supercapacitor | Double-layer, 0.1–3000 F at 2.7 V/cell; energy E = ½CV². | C look=pol val=1 lab0=SC | rc
Safety Capacitor X | Line-to-line across mains (X1/X2). Fails open; 10 nF–1 µF. | C val=100n lab0=CX | xc
Safety Capacitor Y | Line-to-earth (Y1/Y2), small (≤ 4.7 nF) to limit leakage current. | C val=2.2n lab0=CY | xc
Motor Start Capacitor | Electrolytic (non-polar) 70–1000 µF, short duty, gives the start winding a phase shift. | C val=100u | xc
Motor Run Capacitor | Film capacitor 2–80 µF, continuous duty on single-phase PSC motors. | C val=10u | xc
SMD Capacitor | Surface-mount MLCC or tantalum chip (0402–1210). | C val=100n | xc
Feedthrough Capacitor | Coaxial capacitor through a panel, bypasses RF to the chassis. | C val=1n | xc
Power Capacitor | Large capacitor bank unit for power-factor correction: Q_C = V²·ωC (var). | C val=100u | pf
# Inductors & Coils
Air Core Inductor | No core: linear, low L, high Q at RF. L ≈ μ₀N²A/l. V = L·di/dt. | L val=1u | xl
Iron Core Inductor | Laminated iron: high L at mains frequency; saturates at high current. | L look=core val=1 | xl
Ferrite Core Inductor | Ferrite: high μ at kHz–MHz, low loss; SMPS and filters. | L look=ferrite val=100u | xl
Toroidal Inductor | Ring core: closed flux path, low stray field. L = μ₀μᵣN²h·ln(b/a)/(2π). | L look=ferrite val=100u | xl
Choke Coil | Inductor to block AC/ripple while passing DC. | L look=core val=10m | xl
RF Inductor | nH–µH, high Q, high self-resonant frequency. | L val=100n | lc
Power Inductor | Shielded ferrite for DC-DC converters; rated by I_sat and DCR. | L look=ferrite val=10u | xl
SMD Inductor | Chip/wound surface-mount inductor. | L val=10u | xl
Variable Inductor | Adjustable slug core changes L (tuned circuits). | L look=var val=10u | lc
Coupled Inductor | Two windings on one core: M = k√(L₁L₂); v₁ = L₁di₁/dt + M di₂/dt. Reference only (no mutual inductance in the solver). | | mutual
Common Mode Choke | Two windings in the same sense: blocks common-mode noise, passes differential signal. | |
Differential Mode Choke | Series inductor in each line against differential noise. | L look=ferrite val=100u | xl
Solenoid Coil | Long coil: B = μ₀NI/l inside. In DC steady state it is its wire resistance. | L look=core val=10m | xl
Electromagnet Coil | Coil on iron: pull force F ≈ B²A/(2μ₀). | L look=core val=100m | xl
Ignition Coil | Step-up transformer: interrupting primary current gives 20–40 kV (V = L·di/dt). | |
Relay Coil | 5/12/24 V coil; DC model = coil resistance, e.g. 12 V / 30 mA = 400 Ω. | R val=400 lab0=K | ohm
# Power Sources
Battery | DC source with internal resistance r: V_terminal = EMF − I·r. Capacity in Ah. | V look=bat val=9 lab0=B | batt
AA Battery | 1.5 V alkaline (1.2 V NiMH), ≈ 2500 mAh. | V look=bat val=1.5 lab0=B | batt
AAA Battery | 1.5 V alkaline, ≈ 1000 mAh. | V look=bat val=1.5 lab0=B | batt
9V Battery | 9 V (six 1.5 V cells), ≈ 500 mAh. | V look=bat val=9 lab0=B | batt
Lithium-Ion Battery | 3.6–3.7 V nominal (4.2 V full, 3.0 V empty), 18650 ≈ 2500–3500 mAh. | V look=bat val=3.7 lab0=B | batt
Lithium-Polymer Battery | 3.7 V/cell pouch, high discharge C-rate; never over-discharge or puncture. | V look=bat val=3.7 lab0=B | batt
Lead-Acid Battery | 2 V/cell, 12 V (6 cells), 12.6 V full; cars and UPS. | V look=bat val=12 lab0=B | batt
NiMH Battery | 1.2 V/cell, 2000–2800 mAh (AA). | V look=bat val=1.2 lab0=B | batt
NiCd Battery | 1.2 V/cell, robust, memory effect. | V look=bat val=1.2 lab0=B | batt
Button Cell | 1.55 V silver-oxide / 1.5 V alkaline (LR44), watches. | V look=bat val=1.55 lab0=B | batt
Coin Cell | 3 V lithium (CR2032 ≈ 225 mAh). | V look=bat val=3 lab0=B | batt
Solar Cell | One silicon cell: V_oc ≈ 0.6 V, V_mpp ≈ 0.5 V. P_max = FF·V_oc·I_sc. | V look=cell val=0.5 lab0=PV | solar
Solar Panel | 36 cells: V_oc ≈ 21 V, V_mpp ≈ 18 V. | V look=cell val=18 lab0=PV | solar
AC Power Supply | Sinusoidal mains: V_peak = √2·V_rms (230 V rms → 325 V peak), 50/60 Hz. AC is not simulated here. | | rms
DC Power Supply | Regulated DC voltage source. | V val=12 lab0=PS | ohm
SMPS | Switch-mode supply, 80–95 % efficient: P_in = P_out/η. | V val=12 lab0=PS | eff
Linear Power Supply | Transformer + rectifier + linear regulator: low noise, P_loss = (V_in − V_out)·I. | V val=5 lab0=PS | linreg
Bench Power Supply | Adjustable lab supply with current limit (CV/CC modes). | V val=5 lab0=PS | ohm
UPS | Uninterruptible supply: battery + inverter. Backup time ≈ Battery Wh·η / Load W. | | batt
Power Bank | Li-ion pack with 5 V USB boost output. | V look=bat val=5 lab0=B | batt
Fuel Cell | Converts H₂ + O₂ to electricity, ≈ 0.6–0.8 V per cell under load. | V look=cell val=0.7 lab0=FC |
Electric Generator | Rotating machine: E = kΦω (DC) or E_rms = 4.44·f·N·Φ (AC). | |
Alternator | Synchronous AC generator, f = P·n/120 (P poles, n rpm). Car alternators are rectified to 14 V. | | sync
Dynamo | DC generator with a commutator (bicycle dynamos are actually small AC alternators). | |
# Switches
Toggle Switch | Lever switch, SPST/SPDT. Click it in the circuit to open/close. | SW |
Push Button | Momentary contact while pressed (NO). | SW |
Momentary Switch | Returns to rest when released. | SW |
Latching Switch | Stays in its new position (push-on/push-off). | SW |
Rocker Switch | Rocking actuator, mains on/off. | SW |
Slide Switch | Sliding actuator, small PCB SPDT. | SW |
Rotary Switch | Selects one of several positions. | SW |
DIP Switch | Row of tiny switches in a DIP package for configuration. | SW |
Micro Switch | Snap-action switch, small actuating force, NO/NC. | SW |
Limit Switch | Micro switch with a lever/roller that detects end of travel. | SW |
Reed Switch | Glass-sealed contacts closed by a magnet. | SW |
Magnetic Switch | Closed by a nearby magnet (door/window sensor). | SW |
Foot Switch | Floor pedal switch for hands-free control. | SW |
Emergency Stop | Red mushroom latching NC switch: pressing it opens the circuit. | SW closed=true lab0=ES |
Selector Switch | Panel rotary selector (Hand-Off-Auto). | SW |
Knife Switch | Open-blade isolator for high current. | SW |
Float Switch | Liquid level switch moved by a float. | SW |
Pressure Switch | Contacts change at a set pressure. | SW |
Thermal Switch | Bimetal contact that opens/closes at a set temperature (often NC). | SW closed=true lab0=TS |
Proximity Switch | Contactless (inductive/capacitive) detection with a switch output. | SW |
Tactile Switch | Small PCB push button with a click feel. | SW |
Key Switch | Operated by a key (security). | SW |
# Diodes
PN Junction Diode | Conducts when V_D > ≈ 0.7 V (Si). Shockley: I = I_S(e^(V/nV_T) − 1). Model here: ON = 0.7 V, OFF = open. | D dk=diode vf=0.7 |
Rectifier Diode | 1N4001–1N4007: 1 A, 50–1000 V PIV. V_F ≈ 0.7–1 V. | D dk=diode vf=0.7 | rect
Zener Diode | Conducts in reverse at V_Z (regulators, references). Draw the cathode toward +. | D dk=zener vf=0.7 vz=5.1 lab0=DZ | zener
Schottky Diode | Metal–semiconductor: V_F ≈ 0.2–0.4 V, very fast, higher leakage. | D dk=schottky vf=0.3 |
LED | Light-emitting diode: V_F ≈ 1.8 (red) … 3.2 V (blue/white), I ≈ 10–20 mA. R = (V_s − V_F)/I. | D dk=led vf=2 lab0=LED | led
RGB LED | Three LEDs (red ≈ 2 V, green/blue ≈ 3 V) in one package; one resistor per colour. Placed as one colour. | D dk=led vf=3 lab0=LED | led
Infrared LED | IR emitter (850/940 nm), V_F ≈ 1.2–1.5 V. | D dk=led vf=1.2 lab0=LED | led
Laser Diode | Coherent light above the threshold current, V_F ≈ 1.8–2.5 V; needs current control. | D dk=laser vf=1.8 lab0=LD | led
Photodiode | Reverse-biased; photocurrent I_ph ≈ R_λ·P_light (responsivity ≈ 0.5 A/W). | D dk=photo vf=0.7 |
TVS Diode | Transient-voltage suppressor: clamps surges at its breakdown voltage within picoseconds. | D dk=tvs vf=0.7 vz=6.8 |
Varactor Diode | Reverse-biased junction as a voltage-controlled capacitor: C = C₀/(1 + V_R/φ)^m. | D dk=varactor vf=0.7 | lc
Tunnel Diode | Heavily doped: negative-resistance region; microwave oscillators. | |
PIN Diode | Intrinsic layer: RF switch/attenuator, resistance set by DC bias. | D dk=diode vf=0.7 |
Avalanche Diode | Designed for controlled reverse avalanche breakdown (surge protection). | D dk=zener vf=0.7 vz=30 |
Fast Recovery Diode | Short reverse-recovery time t_rr (< 500 ns) for SMPS rectifiers. | D dk=diode vf=0.9 |
Bridge Rectifier | Four diodes: full-wave rectification, V_dc,peak = V_peak − 2·V_F; with a capacitor, ripple ≈ I/(2fC). | | rect
Schottky Barrier Diode | Same as Schottky: low V_F, majority-carrier, no recovery charge. | D dk=schottky vf=0.3 |
# Transistors
NPN Transistor | BJT: I_C = β·I_B, V_BE ≈ 0.7 V, V_CE(sat) ≈ 0.2 V. Pins: base, collector, emitter. | Q pol=npn beta=100 | bjt
PNP Transistor | Current flows emitter → collector; V_EB ≈ 0.7 V. | Q pol=pnp beta=100 | bjt
BJT | Bipolar junction transistor: I_E = I_B + I_C, β = I_C/I_B. Active, saturation or cutoff — the solver finds the region. | Q pol=npn beta=100 | bjt
MOSFET | Square law: saturation I_D = K(v_GS − V_t)², triode I_D = K(2(v_GS − V_t)v_DS − v_DS²). | M ch=n vt=2 K=0.5m | mos
N-Channel MOSFET | Enhancement NMOS: on for v_GS > V_t (≈ 1–4 V); low-side switching. | M ch=n vt=2 K=0.5m | mos
P-Channel MOSFET | Enhancement PMOS: on for v_SG > |V_t|; high-side switching. | M ch=p vt=-2 K=0.5m | mos
JFET | Depletion device: I_D = I_DSS(1 − v_GS/V_P)²; modelled as a MOSFET with V_t = V_P and K = I_DSS/V_P². | M ch=n vt=-4 K=0.625m look=jfet lab0=J | mos
IGBT | MOS input + bipolar output: high-voltage, high-current switch (inverters, VFDs); V_CE(on) ≈ 1.5–2.5 V. | |
Darlington Transistor | Two BJTs: β ≈ β₁β₂ (≈ 1000–30000), V_BE ≈ 1.4 V, V_CE(sat) ≈ 0.9 V. | Q pol=npn beta=10000 vbe=1.4 vsat=0.9 | bjt
Phototransistor | Light acts as base current; I_C ≈ β·I_ph. Base pin can be left open. | Q pol=npn beta=200 look=photo | bjt
UJT | Unijunction: fires when V_E > η·V_BB + 0.7 V (relaxation oscillators, SCR triggers). f ≈ 1/(RC·ln(1/(1−η))). | |
HEMT | High-electron-mobility transistor (GaN/GaAs): RF power and fast switching. | |
RF Transistor | High f_T BJT/FET for RF amplifiers. | Q pol=npn beta=80 | bjt
Power Transistor | High-current BJT (e.g. TIP31, β ≈ 25–50) on a heat sink. | Q pol=npn beta=40 | heatsink
Digital Transistor | BJT with built-in base resistors (pre-biased), driven straight from logic. | Q pol=npn beta=100 | bjt
# Thyristors
SCR | Silicon-controlled rectifier: a gate pulse turns it on; stays on until the current falls below I_H. | |
TRIAC | Bidirectional thyristor for AC phase control (dimmers, motor speed). | |
DIAC | Bidirectional trigger diode: conducts above V_BO ≈ 30 V; fires TRIACs. | |
GTO | Gate turn-off thyristor: a negative gate pulse also turns it off. | |
LASCR | Light-activated SCR (triggered by light). | |
MCT | MOS-controlled thyristor: MOS-gated on and off. | |
PUT | Programmable unijunction: peak voltage set by two resistors, V_P = V_BB·R₂/(R₁+R₂) + 0.7 V. | |
# Relays
Electromechanical Relay | Coil + moving contacts: coil current I = V/R_coil; add a flyback diode across the coil. | R val=400 lab0=K | relay
Solid State Relay (SSR) | Optocoupler + TRIAC/MOSFET: no moving parts, silent; has a small on-state voltage drop. | |
Reed Relay | Reed switch inside a coil: fast, small signal. | | relay
Latching Relay | Holds its position with no coil power (pulse to set/reset). | |
Non-Latching Relay | Returns to rest when the coil is de-energised (standard relay). | | relay
Time Delay Relay | Contacts change after a set delay (on-delay / off-delay). | |
Thermal Relay | Bimetal relay that trips on sustained overcurrent heating. | |
Overload Relay | Protects motors: trips when current exceeds its setting for a time (class 10/20). | |
Automotive Relay | 12 V coil, 30–40 A contacts (ISO mini relay). | R val=90 lab0=K | relay
Power Relay | High-current contacts (10–30 A+). | | relay
Signal Relay | Low-current contacts for signals (≤ 2 A). | | relay
Polarized Relay | Permanent magnet in the coil circuit: coil polarity matters, very sensitive. | |
Impulse Relay | Each pulse toggles the contact (staircase lighting). | |
Safety Relay | Force-guided contacts with redundancy and monitoring (E-stop circuits). | |
Magnetic Relay | Electromagnetic relay: magnetic attraction moves the armature. | | relay
# Magnetic Components
Permanent Magnet | Keeps its magnetisation; characterised by B_r (remanence) and H_c (coercivity). | |
Electromagnet | Field only while current flows: B ≈ μ₀μᵣNI/l. | L look=core val=100m | xl
Neodymium Magnet | NdFeB, strongest common magnet: B_r ≈ 1.2–1.4 T, max ≈ 80 °C (N grade). | |
Ferrite Magnet | Ceramic (barium/strontium ferrite): B_r ≈ 0.4 T, cheap, corrosion-free. | |
Alnico Magnet | Al-Ni-Co: B_r ≈ 1.2 T, very temperature-stable, low H_c. | |
Electromagnetic Coil | Wire coil producing a field: H = NI/l. | L look=core val=10m | xl
Solenoid | Coil + plunger: linear pull when energised. | L look=core val=10m | xl
Magnetic Core | Concentrates flux: reluctance ℛ = l/(μA), Φ = NI/ℛ. | | mag
Ferrite Core | High-resistivity ceramic core for kHz–MHz transformers and inductors. | | mag
Iron Core | Soft iron/silicon steel for 50/60 Hz machines and transformers. | | mag
Laminated Core | Thin insulated steel sheets to cut eddy-current loss (∝ t²). | | mag
Magnetic Shield | High-μ material (mu-metal) that diverts fields around a region. | |
Magnetic Encoder | Magnet + Hall/MR sensor measures angle/position. | |
Magnetic Coupling | Transmits torque through a wall with magnets (sealed pumps). | |
Magnetic Levitation Module | Electromagnet + position sensor + feedback holds an object in the air. | |
Magnetic Latch | Holds a door/lid with a magnet. | |
Magnetic Separator | Removes ferrous material from a material flow. | |
# Transformers
Step-Up Transformer | N_s > N_p: V_s/V_p = N_s/N_p, I_s/I_p = N_p/N_s. AC only. | XF n=1:10 lab0=T | xfmr
Step-Down Transformer | N_s < N_p, e.g. 230 V → 12 V. | XF n=230:12 lab0=T | xfmr
Isolation Transformer | 1:1 ratio, galvanic isolation for safety. | XF n=1:1 lab0=T | xfmr
Autotransformer | Single tapped winding (variac); no isolation. | | xfmr
Current Transformer (CT) | I_s = I_p·N_p/N_s; secondary must never be left open. | XF n=1:100 lab0=T | xfmr
Potential Transformer (PT) | Steps high voltage down to ≈ 110 V for metering. | XF n=100:1 lab0=T | xfmr
Pulse Transformer | Passes fast pulses with isolation (gate drive). | XF n=1:1 lab0=T | xfmr
Audio Transformer | Matches impedances: Z_p/Z_s = (N_p/N_s)². | XF n=20:1 lab0=T | xfmr
RF Transformer | Wideband/tuned coupling at RF (baluns, IF transformers). | XF n=1:1 lab0=T | xfmr
Flyback Transformer | Coupled inductor storing energy (E = ½LI²) in flyback converters and CRTs. | | xfmr
Power Transformer | Mains/power transformer rated in VA: S = V·I. | XF n=230:24 lab0=T | xfmr
Distribution Transformer | 11 kV/400 V substation transformer, 100 kVA–2.5 MVA. | XF n=11000:400 lab0=T | xfmr
Toroidal Transformer | Ring core: compact, low stray field, high efficiency. | XF n=230:12 lab0=T | xfmr
Ferrite Transformer | High-frequency transformer in SMPS. | XF n=10:1 lab0=T | xfmr
Three Phase Transformer | Δ/Y windings; S = √3·V_L·I_L. | | xfmr
Switching Transformer | SMPS transformer at 20 kHz–1 MHz. | XF n=10:1 lab0=T | xfmr
# Electric Motors
DC Motor | V = E + I·R_a, E = k·ω, T = k·I. Shown as its winding resistance when stalled. | R look=motor val=10 lab0=MOT | motor
AC Motor | Runs on AC: induction or synchronous. P = √3·V·I·cosφ·η (3-phase). | | motor
Brushed DC Motor | Commutator + brushes; speed ∝ voltage. | R look=motor val=10 lab0=MOT | motor
Brushless DC Motor (BLDC) | Electronic commutation by a driver, high efficiency. | | motor
Stepper Motor | Moves in steps (1.8° = 200 steps/rev); speed = steps/s × step angle. | | motor
Servo Motor | Motor + feedback + controller; hobby servos: 1–2 ms pulse every 20 ms sets the angle. | | motor
Induction Motor | Slip s = (n_s − n)/n_s, n_s = 120f/P. | | sync
Synchronous Motor | Runs exactly at n_s = 120f/P. | | sync
Universal Motor | Series-wound, runs on AC or DC; high speed (drills, mixers). | R look=motor val=20 lab0=MOT | motor
Linear Motor | Produces straight-line force (unrolled motor). F = B·I·L. | |
Reluctance Motor | Torque from the rotor seeking minimum reluctance. | |
Switched Reluctance Motor | Phases switched in sequence; simple rotor, no magnets. | |
Shaded Pole Motor | Small single-phase induction motor, low torque (fans). | | sync
Split Phase Motor | Single-phase induction with a start winding. | | sync
Three Phase Motor | P = √3·V_L·I_L·cosφ·η. | | motor
Single Phase Motor | P = V·I·cosφ·η, needs a start method. | | motor
Servo Actuator | Servo with a linear or rotary output and position control. | |
Gear Motor | Motor + gearbox: T_out = T·i·η, n_out = n/i. | R look=motor val=10 lab0=MOT | motor
Coreless Motor | Ironless rotor: low inertia, no cogging (pagers, drones). | R look=motor val=5 lab0=MOT | motor
# Generators & Actuators
DC Generator | E = kΦω; V = E − I·R_a. | |
AC Generator | E_rms = 4.44·f·N·Φ_max. | | sync
Alternator (machine) | Synchronous generator, f = P·n/120. | | sync
Linear Actuator | Motor + lead screw: F ≈ 2πηT/lead. | |
Rotary Actuator | Produces limited rotation (pneumatic, electric). | |
Solenoid Actuator | Coil + plunger: force ≈ (NI)²μ₀A/(2g²). DC model = coil resistance. | R val=24 lab0=SOL | relay
Electromagnetic Clutch | Couples two shafts when the coil is energised. | |
Electromagnetic Brake | Holds/stops a shaft magnetically (often fail-safe: brakes with no power). | |
Magnetic Bearing | Supports a shaft with magnetic forces, no contact. | |
Voice Coil Actuator | Coil in a magnet gap: F = B·L·I (speakers, HDD heads). | |
Solenoid Valve | Coil opens/closes a fluid valve; DC model = coil resistance. | R val=30 lab0=SV | relay
Electromagnetic Lock | Holding magnet on a door, 12/24 V, hundreds of kg holding force. | R val=40 lab0=EL | relay
# Integrated Circuits
Operational Amplifier (Op-Amp) | Ideal: v₊ = v₋, no input current. Inverting gain −R_f/R_in, non-inverting 1 + R_f/R_g. | OA |
Comparator | Output high when V₊ > V₋ (open collector often needs a pull-up). | |
Timer IC | Generates delays/oscillations (555, 556). | | t555
555 Timer | Astable: f = 1.44/((R₁+2R₂)C), duty = (R₁+R₂)/(R₁+2R₂). Monostable: t = 1.1RC. | | t555
Voltage Regulator | Linear (78xx fixed, LM317 adjustable): V_out = 1.25(1 + R₂/R₁). | | lm317
Switching Regulator | Buck D = V_out/V_in, boost V_out = V_in/(1 − D). | | buck
PWM Controller | Generates the switching duty cycle for converters/motors: V_avg = D·V. | | buck
Audio Amplifier IC | LM386/TDA: P = V_rms²/R_L. | |
Motor Driver | Drives motor currents from logic signals. | |
H-Bridge Driver | Four switches reverse motor polarity (L298N, DRV8833). | |
Logic Gate IC | 74xx / 40xx gate packages — try them in the Logic simulator. | logic |
ADC | Analog → digital: code = V_in/V_ref·2ⁿ; LSB = V_ref/2ⁿ. | | adc
DAC | Digital → analog: V_out = V_ref·D/2ⁿ. | | adc
Microcontroller | CPU + memory + I/O on one chip (AVR, PIC, STM32, ESP32). | |
Microprocessor | CPU needing external memory/peripherals. | |
FPGA | Reconfigurable logic blocks + routing, programmed in HDL. | |
CPLD | Smaller programmable logic, non-volatile. | |
Memory IC | Stores data (volatile or non-volatile). | |
RAM | Volatile read/write memory (SRAM, DRAM). | |
ROM | Read-only memory. | |
EEPROM | Byte-erasable non-volatile memory (≈ 10⁶ writes). | |
Flash Memory | Block-erasable non-volatile memory (NOR/NAND). | |
DSP | Digital signal processor (fast multiply-accumulate). | |
RTC | Real-time clock with a 32.768 kHz crystal (2¹⁵ Hz → 1 s). | |
PMIC | Power-management IC: several regulators + sequencing. | |
BMS IC | Battery management: cell monitoring, balancing, protection. | |
USB Controller | Implements the USB protocol (e.g. CH340, FT232). | |
Ethernet Controller | MAC/PHY for Ethernet (e.g. W5500, ENC28J60). | |
CAN Bus Controller | CAN protocol controller + transceiver (MCP2515 + TJA1050). | |
Communication IC | UART/RS-485/I²C/SPI interface ICs. | |
Touch Controller | Reads capacitive/resistive touch panels. | |
Display Driver | Drives LCD/LED/OLED displays (e.g. MAX7219, SSD1306). | |
Sensor Interface IC | Conditions sensor signals (amplify, linearise, digitise). | |
Wireless Transceiver IC | RF transmit/receive (nRF24L01, CC1101). | |
# Logic Gates
AND Gate | Y = A·B — try it in the Logic simulator. | logic |
OR Gate | Y = A + B | logic |
NOT Gate | Y = A̅ | logic |
NAND Gate | Y = (A·B)̅ — universal gate. | logic |
NOR Gate | Y = (A + B)̅ — universal gate. | logic |
XOR Gate | Y = A ⊕ B | logic |
XNOR Gate | Y = (A ⊕ B)̅ | logic |
Buffer | Y = A (drive strength, isolation). | logic |
Tri-State Buffer | Y = A when enabled, high-impedance otherwise. | logic |
# Timing & Frequency
Crystal Oscillator | Quartz resonator + amplifier: ±10–50 ppm stable clock. | |
Quartz Crystal | Piezoelectric resonator; series/parallel resonance, load capacitance C_L. | |
Ceramic Resonator | Cheaper than quartz, ±0.5 % accuracy. | |
RC Oscillator | Frequency set by R and C, e.g. phase-shift f = 1/(2πRC√6). | | rc
LC Oscillator | f = 1/(2π√LC) (Colpitts, Hartley). | | lc
VCO | Voltage-controlled oscillator: f = f₀ + K_v·V. | |
PLL | Phase-locked loop: f_out = N·f_ref. | |
Clock Generator | Produces one or more system clocks. | |
Frequency Divider | f_out = f_in/N (counters, flip-flops). | |
Frequency Multiplier | f_out = N·f_in (PLL or harmonics). | |
Crystal Filter | Narrow band-pass filter made with crystals (IF stages). | |
Ceramic Filter | Ceramic band-pass filter (455 kHz, 10.7 MHz). | |
# Optoelectronic
LED (opto) | Light emitter, R = (V_s − V_F)/I. | D dk=led vf=2 lab0=LED | led
OLED | Organic LED display: self-emissive, no backlight. | |
LCD | Liquid crystal display; needs a backlight or reflector. | |
TFT Display | Active-matrix colour LCD. | |
Seven Segment Display | 7 LEDs (a–g) + DP, common anode/cathode; one resistor per segment. | | led
Dot Matrix Display | LED grid driven by multiplexing. | |
Photodiode (opto) | Light → current (reverse biased). | D dk=photo vf=0.7 |
Phototransistor (opto) | Light → amplified current. | Q pol=npn beta=200 look=photo | bjt
Optocoupler | LED + photodetector: isolation; CTR = I_C/I_F. | |
Optoisolator | Same as optocoupler (isolation rated in kV). | |
Laser Diode (opto) | Coherent emitter driven by a constant-current driver. | D dk=laser vf=1.8 lab0=LD | led
IR Transmitter | IR LED, usually modulated at 38 kHz. | D dk=led vf=1.2 lab0=LED | led
IR Receiver | Demodulating receiver module (TSOP38238). | |
Light Sensor | LDR, photodiode or ambient light sensor IC. | R look=ldr model=ldr val=10k lux=10 lab0=LDR |
Optical Encoder | Slotted disc + optics: angle = counts·360°/(PPR·4) in quadrature. | |
Fiber Optic Transceiver | Converts electrical ↔ optical signals. | |
Photovoltaic Cell | Solar cell, V_oc ≈ 0.6 V. | V look=cell val=0.5 lab0=PV | solar
RGB LED Module | Three LEDs (often WS2812 addressable). | | led
# Temperature Sensors
NTC Thermistor | R(T) = R₂₅·e^(B(1/T − 1/298.15)). | R look=therm model=ntc val=10k B=3950 T=25 lab0=RT | ntc
PTC Thermistor | R rises with T. | R look=therm model=ptc val=100 T=25 lab0=RT |
Thermocouple | Seebeck: V = S·(T − T_ref), type K S ≈ 41 µV/°C. Placed as a source. | V model=tc S=41u T=100 val=0 lab0=TC |
RTD | R = R₀(1 + αT), α = 0.00385 /°C (platinum). | R look=therm model=rtd val=100 T=25 lab0=RTD |
PT100 | Platinum RTD, 100 Ω at 0 °C, 138.5 Ω at 100 °C. | R look=therm model=rtd val=100 T=25 lab0=RTD |
PT1000 | Platinum RTD, 1000 Ω at 0 °C. | R look=therm model=rtd val=1000 T=25 lab0=RTD |
Digital Temperature Sensor | DS18B20 (1-Wire), LM75/TMP102 (I²C): reads °C directly. | |
IR Temperature Sensor | Thermopile (MLX90614): non-contact, Stefan–Boltzmann P = εσT⁴. | |
Thermal Switch (sensor) | Bimetal switch at a set temperature. | SW closed=true lab0=TS |
# Motion & Orientation Sensors
Accelerometer | MEMS proof mass: measures acceleration in g (incl. gravity). | |
Gyroscope | MEMS Coriolis sensor: angular rate in °/s. | |
IMU | Accelerometer + gyro (+ magnetometer), 6/9 DoF (MPU6050). | |
PIR Sensor | Passive infrared: detects moving warm bodies. | |
Tilt Sensor | Ball/mercury switch that closes when tilted. | SW |
Vibration Sensor | Spring/piezo sensor for shocks and vibration. | |
Motion Sensor | Detects motion (PIR, microwave or ultrasonic). | |
Rotary Encoder | Incremental A/B quadrature pulses; rpm = pulses/s ÷ PPR × 60. | |
Linear Encoder | Measures linear position with a scale. | |
# Distance & Proximity Sensors
Ultrasonic Sensor | HC-SR04: d = v·t/2, v ≈ 343 m/s. | | ultra
IR Distance Sensor | Sharp GP2Y: triangulation, analog output vs distance. | |
Inductive Proximity Sensor | Detects metal by eddy currents (≈ 2–30 mm). | |
Capacitive Proximity Sensor | Detects any material by capacitance change. | |
Magnetic Proximity Sensor | Reed/Hall sensor detecting a magnet. | |
Laser Distance Sensor | Laser time-of-flight or phase: d = c·t/2. | |
LiDAR | Scanning laser ranging, d = c·t/2. | |
ToF Sensor | Time-of-flight (VL53L0X): d = c·t/2. | |
# Pressure & Environmental Sensors
Pressure Sensor | Strain gauge/piezoresistive bridge; P = F/A. | |
Barometric Sensor | Absolute air pressure (BMP280); altitude h ≈ 44330(1 − (P/P₀)^0.19). | |
Humidity Sensor | Capacitive RH sensor (DHT22, SHT31). | |
Gas Sensor | Metal-oxide (MQ series): R_s/R₀ varies with gas concentration. | |
Smoke Sensor | Optical or ionisation smoke detector. | |
CO Sensor | Electrochemical or MQ-7 carbon-monoxide sensor. | |
CO2 Sensor | NDIR (MH-Z19, SCD30): ppm CO₂. | |
Air Quality Sensor | VOC/particulate sensors (SGP30, PMS5003). | |
Water Level Sensor | Resistive/float/ultrasonic level sensing. | |
Flow Sensor | Hall turbine: Q = f/K (pulses per litre). | |
Rain Sensor | Resistive plate: R drops when wet. | |
Soil Moisture Sensor | Resistive or capacitive probe. | |
pH Sensor | Glass electrode: ≈ −59.16 mV per pH at 25 °C. | |
Conductivity Sensor | κ = G·K_cell (S/cm), water quality. | |
# Electrical & Magnetic Sensors
Current Sensor | Shunt (V = IR), Hall (ACS712: 185 mV/A for 5 A) or CT. | R val=0.01 lab0=Rsh | ohm
Voltage Sensor | Divider module: V_out = V_in·R₂/(R₁+R₂). | | div
Hall Effect Sensor | V_H = I·B/(n·q·t): output ∝ magnetic field. | |
Magnetic Field Sensor | Measures B (Hall, MR, fluxgate). | |
Fluxgate Magnetometer | Very sensitive DC field measurement (nT). | |
Magnetoresistive Sensor | AMR/GMR/TMR: resistance changes with field. | |
CT Sensor | Clamp current transformer: I_s = I_p/N. | | xfmr
Rogowski Coil | Air-core coil: v = M·di/dt, integrated to give i. | |
AC Current Sensor | CT or Hall sensor for AC. | | xfmr
DC Current Sensor | Hall or shunt (CTs do not sense DC). | R val=0.01 lab0=Rsh | ohm
# Protection
Fuse | Opens when I exceeds its rating (I²t). Set the rating in the part — the solver warns when it would blow. | FU rating=1 |
Resettable Fuse | PTC polyfuse: trips to high resistance, resets when cooled. | FU rating=0.5 lab0=PF |
Circuit Breaker | Thermal-magnetic switch that trips on overload/short; resettable. | FU rating=10 lab0=CB |
MCB | Miniature circuit breaker, 6–63 A, curves B/C/D (3–5×, 5–10×, 10–20× I_n). | FU rating=16 lab0=MCB |
MCCB | Moulded-case breaker, 16–1600 A, adjustable trip. | FU rating=100 lab0=CB |
RCD | Residual-current device: trips when I_L − I_N > 30 mA (personnel protection). | |
RCCB | RCD without overcurrent protection. | |
RCBO | RCD + MCB in one device. | |
Thermal Fuse | One-shot fuse that opens at a set temperature. | FU rating=2 lab0=TF |
Surge Protector | SPD with MOVs/GDTs that diverts surges to earth. | |
MOV | Metal-oxide varistor: clamps over-voltage. | R look=vdr val=1M lab0=RV |
TVS Diode (protection) | Fast clamp at V_BR. | D dk=tvs vf=0.7 vz=6.8 |
GDT | Gas discharge tube: arcs over at its spark-over voltage, very high surge current. | |
ESD Protection Diode | Low-capacitance TVS array on data lines. | D dk=tvs vf=0.7 vz=5.5 |
Overvoltage Protection | Crowbar/zener/TVS circuit that clamps or disconnects. | D dk=zener vf=0.7 vz=5.1 lab0=DZ | zener
Overcurrent Protection | Fuse, breaker or electronic current limit. | FU rating=1 |
Reverse Polarity Protection | Series diode (loses V_F) or P-MOSFET in the supply line. | D dk=schottky vf=0.3 |
Ground Fault Protection | Detects current leaking to earth (RCD/GFCI). | |
# Industrial Control
Contactor | Heavy-duty relay for motors: coil A1–A2, main contacts L1–L3 → T1–T3. | |
Thermal Overload Relay | Bimetal motor protection set to the motor's full-load current. | |
Motor Starter | Contactor + overload relay (DOL, star-delta: I_start reduced to 1/3). | |
VFD | Variable frequency drive: n = 120f/P × (1 − s), keeps V/f constant. | | sync
Soft Starter | Ramps motor voltage with thyristors to limit inrush. | |
PLC | Programmable logic controller: ladder logic, digital/analog I/O. | |
HMI | Human-machine interface touch panel for a PLC. | |
PID Controller | u = K_p·e + K_i∫e dt + K_d·de/dt. | |
Temperature Controller | PID/on-off controller with thermocouple/RTD input. | |
Industrial Timer | On/off-delay timing relay. | |
Counter Module | Counts pulses (high-speed counters). | |
Control Relay | Auxiliary relay for control logic. | | relay
Safety Controller | Monitors safety inputs (E-stops, light curtains). | |
Motor Protection Relay | Electronic protection: overload, phase loss, imbalance. | |
Power Controller | Thyristor (SCR) power regulator for heaters. | |
Servo Drive | Closed-loop amplifier for servo motors. | |
Stepper Driver | Drives stepper coils with current chopping and microstepping (A4988, TMC2209). | |
# Connectors & Terminals
Male Connector | Plug with pins. | |
Female Connector | Socket receiving pins. | |
Pin Header | 2.54 mm pitch male pins. | |
Socket Header | 2.54 mm female header. | |
Terminal Block | Screw/spring clamps for wires. | |
Screw Terminal | PCB screw terminal (5.08 mm pitch). | |
JST Connector | Small wire-to-board (PH 2.0, XH 2.54 mm). | |
Molex Connector | KK 2.54, Micro-Fit, Mini-Fit families. | |
USB Connector | Type-A/B/C, micro-USB; 5 V (USB-PD up to 48 V). | |
HDMI Connector | Digital audio/video, 19 pins. | |
RJ45 | 8P8C Ethernet jack. | |
BNC Connector | Bayonet coax, 50/75 Ω (test equipment). | |
SMA Connector | Threaded RF coax up to ≈ 18 GHz. | |
RCA Connector | Phono jack for audio/video. | |
Banana Plug | 4 mm test lead plug. | |
Alligator Clip | Spring clip for temporary connections. | |
PCB Connector | Board-mounted connector of any type. | |
Wire-to-Wire Connector | Joins two cables. | |
Wire-to-Board Connector | Joins a cable to a PCB. | |
Battery Holder | Holds cells (AA, 18650, coin). | |
IC Socket | DIP socket so an IC can be removed. | |
Relay Socket | Base for plug-in relays. | |
# Wires & Cables
Copper Wire | ρ = 1.68×10⁻⁸ Ω·m. R = ρL/A. | | wire
Aluminum Wire | ρ = 2.65×10⁻⁸ Ω·m, lighter, bigger cross-section needed. | | wire
Solid Core Wire | Single conductor: breadboards, fixed wiring. | | wire
Stranded Wire | Many strands: flexible. | | wire
Hookup Wire | 22–24 AWG insulated wire. | | wire
Jumper Wire | Pre-terminated breadboard wires. | |
Coaxial Cable | Z₀ = (60/√εᵣ)·ln(D/d): 50 Ω RF, 75 Ω video. | |
Twisted Pair | Twisting cancels induced noise (differential signals). | |
Shielded Cable | Braid/foil shield against EMI. | |
Ribbon Cable | Flat multi-conductor IDC cable. | |
FFC | Flat flexible cable for compact connections. | |
Fiber Optic Cable | Light in glass/plastic core; single-mode or multimode. | |
High Voltage Cable | Thick insulation rated for kV. | |
Ground Wire | Protective earth (green/yellow). | | wire
Magnet Wire | Enamelled copper for coils. | | wire
Ethernet Cable | Cat5e/6 twisted pairs, 100 m max per segment. | |
# Audio
Speaker | Voice coil, 4/8 Ω. P = V_rms²/R. | R look=spk val=8 lab0=SPK |
Microphone | Converts sound to an electrical signal. | |
Piezo Buzzer | Piezo disc; needs an AC/PWM drive (passive) or has an oscillator (active). | |
Magnetic Buzzer | Electromagnetic buzzer with a coil. | |
Piezoelectric Transducer | Converts mechanical stress ↔ voltage. | |
Audio Transformer (audio) | Impedance matching: Z_p/Z_s = (N_p/N_s)². | | xfmr
Audio Amplifier | Raises signal power: gain in dB = 20·log(V_out/V_in). | |
Headphone Driver | Small dynamic driver, 16–300 Ω. | R look=spk val=32 lab0=SPK |
Electret Microphone | Pre-polarised capacitor mic with a JFET; needs bias (≈ 2.2 kΩ to V+). | |
Dynamic Microphone | Moving coil in a magnet, robust, no power needed. | |
Condenser Microphone | Capacitor mic, needs 48 V phantom power. | |
Horn Speaker | Horn-loaded driver, high efficiency (PA systems). | R look=spk val=8 lab0=SPK |
# Thermal Management
Heat Sink | T_j = T_a + P·(θ_jc + θ_cs + θ_sa). | | heatsink
Cooling Fan | Brushless DC fan, airflow in CFM. | R look=motor val=60 lab0=FAN |
Thermal Pad | Soft conductive pad between part and heat sink. | |
Thermal Paste | Fills air gaps, k ≈ 1–10 W/m·K. | |
Peltier Module | Thermoelectric cooler: moves heat with current (Q = αIT − ½I²R − KΔT). | |
TEC | Thermoelectric cooler (Peltier). | |
TIM | Thermal interface material (paste, pad, phase-change). | |
Heat Pipe | Evaporation/condensation moves heat with tiny ΔT. | |
Liquid Cooling Pump | Circulates coolant through a cold plate and radiator. | |
Temperature Controlled Fan | Fan speed set by a thermistor/controller. | |
# RF & Communication
Antenna | Radiates/receives waves: λ = c/f. | | antenna
Dipole Antenna | Half-wave length ≈ 0.95·λ/2, Z ≈ 73 Ω. | | antenna
Monopole Antenna | Quarter-wave over a ground plane, Z ≈ 36 Ω. | | antenna
Patch Antenna | Microstrip patch on a PCB, L ≈ λ/(2√εᵣ). | | antenna
Yagi Antenna | Directional: driven element + reflector + directors. | | antenna
Helical Antenna | Helix, circular polarisation (satellites). | | antenna
RF Amplifier | Gain in dB: G = 10·log(P_out/P_in). | | db
RF Mixer | Produces f₁ ± f₂ (frequency conversion). | |
RF Filter | Band-pass/low-pass at RF (LC, SAW, cavity). | | lc
RF Oscillator | Generates the carrier (LC, crystal, VCO). | | lc
RF Transceiver | Transmitter + receiver. | |
RF Switch | Routes RF signals (PIN diode or MEMS). | |
RF Attenuator | Reduces power by a set number of dB. | | db
Directional Coupler | Samples forward/reflected power. | | db
Power Divider | Splits power (Wilkinson: −3 dB each). | | db
Balun | Balanced ↔ unbalanced conversion. | |
Circulator | Three-port non-reciprocal: 1 → 2 → 3 → 1. | |
Isolator | Passes power one way only. | |
Waveguide | Hollow metal guide, cutoff f_c = c/(2a) (TE₁₀). | |
Duplexer | Lets TX and RX share one antenna. | |
GPS Module | Satellite positioning receiver (NEO-6M), NMEA over UART. | |
Bluetooth Module | 2.4 GHz short range (HC-05, BLE). | |
Wi-Fi Module | 2.4/5 GHz (ESP8266/ESP32). | |
GSM Module | Cellular modem (SIM800L); needs 2 A current peaks. | |
LoRa Module | Long-range low-power radio (SX1276). | |
NFC Module | 13.56 MHz near-field communication (PN532). | |
Zigbee Module | IEEE 802.15.4 mesh networking (XBee). | |
# Advanced Electronic Components
Memristor | Resistance depends on charge history: v = M(q)·i. | |
Superconducting Component | Zero DC resistance below T_c (Josephson junctions, SQUIDs). | |
Gunn Diode | Negative differential resistance in GaAs: microwave oscillator. | |
IMPATT Diode | Avalanche transit-time microwave oscillator. | |
Vacuum Tube | Thermionic valve; amplifies with grid voltage. | |
Triode | Cathode, grid, anode: μ = r_p·g_m. | |
Tetrode | Adds a screen grid (lower capacitance). | |
Pentode | Adds a suppressor grid. | |
CRT | Cathode-ray tube with electron beam deflection. | |
Gas Discharge Tube | Ionised gas conducts above the strike voltage. | |
Spark Gap | Air gap breaks down at ≈ 3 kV/mm. | |
Piezoelectric Crystal | Generates charge under stress (Q = d·F). | |
SAW Filter | Surface acoustic wave filter, sharp RF band-pass. | |
MEMS Device | Micro-electro-mechanical system. | |
Microelectromechanical Sensor | MEMS sensor (accelerometer, mic, pressure). | |
Quantum Dot Component | Nanocrystals with size-tuned bandgap (displays, sensors). | |
Graphene Transistor | Experimental very-high-mobility FET. | |
Photonic IC | Integrated optics: waveguides, modulators, detectors. | |
# PCB Components & Structures
PCB | Printed circuit board (FR-4, εᵣ ≈ 4.5). | | trace
Single Layer PCB | Copper on one side. | | trace
Double Layer PCB | Copper on both sides, plated vias. | | trace
Multilayer PCB | 4+ layers with inner planes. | | trace
Flexible PCB | Polyimide flex circuit. | |
Rigid-Flex PCB | Rigid boards joined by flex layers. | |
Copper Trace | IPC-2221: I = k·ΔT^0.44·A^0.725 (A in mil², k = 0.048 outer). | | trace
Via | Plated hole connecting layers. | |
Through-Hole Pad | Pad for leaded parts. | |
SMD Pad | Land for surface-mount parts. | |
Ground Plane | Copper area as low-impedance return. | |
Power Plane | Copper plane distributing the supply. | |
Test Point | Probe access pad. | |
Jumper (PCB) | Wire/0 Ω link between points. | R val=0.001 lab0=J |
Solder Bridge | Solder joint linking two pads (configuration). | |
Solder Mask | Protective coating (usually green). | |
Silkscreen | Printed component legends. | |
Mounting Hole | Hole for screws/standoffs. | |
# Test & Measurement Equipment
Multimeter | Measures V, I, R. Place it as an ammeter (in series) or voltmeter (in parallel). | AM |
Ammeter | Ideal: zero resistance, connect in series; reads the current through it. | AM |
Voltmeter | Ideal: infinite resistance, connect across; reads the voltage between its pins. | VM |
Oscilloscope | Displays voltage vs time; V/div and s/div. | |
Function Generator | Produces sine/square/triangle waves. | |
Logic Analyzer | Captures many digital signals and decodes protocols. | |
LCR Meter | Measures L, C, R at a test frequency. | | xc
Clamp Meter | Measures current by clamping around one conductor. | AM |
Power Analyzer | P, S, Q, PF and harmonics: PF = P/S. | | pf
Frequency Counter | Counts cycles per second. | |
ESR Meter | Measures a capacitor's equivalent series resistance. | |
Insulation Tester | Megger: applies 250–5000 V to measure MΩ–GΩ. | |
Continuity Tester | Beeps for low resistance (< ≈ 50 Ω). | |
Spectrum Analyzer | Shows power vs frequency. | |
Signal Generator | Produces RF/audio test signals. | |
Electronic Load | Draws a set constant current/power/resistance. | |
Component Tester | Identifies parts and pinouts (transistor tester). | |
`;

// ---------- calculators: inputs [key, label, default], f(values) → [[label, value, unit]] ----------
const PI = Math.PI;
const CALC = {
  ohm: {t: "Ohm's law", in: [['V', 'V (V)', '12'], ['R', 'R (Ω)', '1k']], f: ({V, R}) => [['I', V / R, 'A'], ['P', V * V / R, 'W']]},
  div: {t: 'Voltage divider', in: [['Vin', 'V_in (V)', '10'], ['R1', 'R₁ top (Ω)', '10k'], ['R2', 'R₂ bottom (Ω)', '10k']], f: ({Vin, R1, R2}) => [['V_out', Vin * R2 / (R1 + R2), 'V'], ['I', Vin / (R1 + R2), 'A']]},
  wire: {t: 'Wire resistance R = ρL/A', in: [['L', 'Length (m)', '10'], ['A', 'Area (mm²)', '1.5'], ['rho', 'ρ (Ω·m), Cu 1.68e-8, Al 2.65e-8', '1.68e-8'], ['I', 'Current (A)', '10']], f: ({L, A, rho, I}) => { const R = rho * L / (A * 1e-6); return [['R', R, 'Ω'], ['Voltage drop', I * R, 'V'], ['Loss', I * I * R, 'W']]; }},
  ntc: {t: 'NTC thermistor R(T)', in: [['R25', 'R₂₅ (Ω)', '10k'], ['B', 'B (K)', '3950'], ['T', 'T (°C)', '50']], f: ({R25, B, T}) => [['R(T)', R25 * Math.exp(B * (1 / (T + 273.15) - 1 / 298.15)), 'Ω']]},
  xc: {t: 'Capacitive reactance', in: [['C', 'C (F)', '100n'], ['f', 'f (Hz)', '1k'], ['V', 'V (V)', '5']], f: ({C, f, V}) => [['X_C = 1/(2πfC)', 1 / (2 * PI * f * C), 'Ω'], ['Charge Q = CV', C * V, 'C'], ['Energy ½CV²', C * V * V / 2, 'J']]},
  xl: {t: 'Inductive reactance', in: [['L', 'L (H)', '10m'], ['f', 'f (Hz)', '1k'], ['I', 'I (A)', '1']], f: ({L, f, I}) => [['X_L = 2πfL', 2 * PI * f * L, 'Ω'], ['Energy ½LI²', L * I * I / 2, 'J']]},
  lc: {t: 'LC resonance', in: [['L', 'L (H)', '10u'], ['C', 'C (F)', '100p']], f: ({L, C}) => [['f₀ = 1/(2π√LC)', 1 / (2 * PI * Math.sqrt(L * C)), 'Hz'], ['Z₀ = √(L/C)', Math.sqrt(L / C), 'Ω']]},
  rc: {t: 'RC time constant', in: [['R', 'R (Ω)', '10k'], ['C', 'C (F)', '10u']], f: ({R, C}) => [['τ = RC', R * C, 's'], ['5τ (≈ full charge)', 5 * R * C, 's'], ['f_c = 1/(2πRC)', 1 / (2 * PI * R * C), 'Hz']]},
  mutual: {t: 'Mutual inductance', in: [['L1', 'L₁ (H)', '1m'], ['L2', 'L₂ (H)', '4m'], ['k', 'k (0–1)', '0.9']], f: ({L1, L2, k}) => { const M = k * Math.sqrt(L1 * L2); return [['M = k√(L₁L₂)', M, 'H'], ['Series aiding L₁+L₂+2M', L1 + L2 + 2 * M, 'H'], ['Series opposing L₁+L₂−2M', L1 + L2 - 2 * M, 'H']]; }},
  pf: {t: 'Power-factor correction', in: [['P', 'P (W)', '10k'], ['pf1', 'PF now', '0.7'], ['pf2', 'PF target', '0.95'], ['V', 'V (V rms)', '400'], ['f', 'f (Hz)', '50']], f: ({P, pf1, pf2, V, f}) => { const Q = P * (Math.tan(Math.acos(pf1)) - Math.tan(Math.acos(pf2))); return [['Q_C needed', Q, 'var'], ['C = Q/(ωV²)', Q / (2 * PI * f * V * V), 'F']]; }},
  batt: {t: 'Battery life', in: [['Ah', 'Capacity (mAh)', '2500'], ['I', 'Load (mA)', '100'], ['V', 'Voltage (V)', '3.7']], f: ({Ah, I, V}) => [['Time ≈ capacity / load', Ah / I * 3600, 's'], ['Energy', Ah * 1e-3 * V, 'Wh']]},
  solar: {t: 'Solar cell / panel', in: [['Voc', 'V_oc (V)', '21'], ['Isc', 'I_sc (A)', '5.5'], ['FF', 'Fill factor', '0.75'], ['G', 'Irradiance (W/m²)', '1000'], ['A', 'Area (m²)', '0.65']], f: ({Voc, Isc, FF, G, A}) => { const P = FF * Voc * Isc; return [['P_max = FF·V_oc·I_sc', P, 'W'], ['Efficiency', P / (G * A) * 100, '%']]; }},
  rms: {t: 'AC values', in: [['Vrms', 'V_rms (V)', '230'], ['f', 'f (Hz)', '50']], f: ({Vrms, f}) => [['V_peak = √2·V_rms', Math.SQRT2 * Vrms, 'V'], ['V_pp', 2 * Math.SQRT2 * Vrms, 'V'], ['Period T = 1/f', 1 / f, 's'], ['ω = 2πf', 2 * PI * f, 'rad/s']]},
  eff: {t: 'Efficiency', in: [['Po', 'P_out (W)', '60'], ['eta', 'η (0–1)', '0.88'], ['Vin', 'V_in (V)', '230']], f: ({Po, eta, Vin}) => [['P_in = P_out/η', Po / eta, 'W'], ['Loss', Po / eta - Po, 'W'], ['I_in', Po / eta / Vin, 'A']]},
  linreg: {t: 'Linear regulator loss', in: [['Vin', 'V_in (V)', '12'], ['Vo', 'V_out (V)', '5'], ['I', 'I (A)', '0.5']], f: ({Vin, Vo, I}) => [['P_loss = (V_in − V_out)·I', (Vin - Vo) * I, 'W'], ['Efficiency ≈ V_out/V_in', Vo / Vin * 100, '%']]},
  sync: {t: 'AC machine speed', in: [['f', 'f (Hz)', '50'], ['P', 'Poles', '4'], ['n', 'Rotor speed (rpm)', '1440']], f: ({f, P, n}) => { const ns = 120 * f / P; return [['n_s = 120f/P', ns, 'rpm'], ['Slip s', (ns - n) / ns * 100, '%']]; }},
  rect: {t: 'Rectifier with capacitor', in: [['Vrms', 'V_rms (V)', '12'], ['Vf', 'V_F per diode (V)', '0.7'], ['I', 'Load (A)', '0.5'], ['C', 'C (F)', '2200u'], ['f', 'Mains f (Hz)', '50']], f: ({Vrms, Vf, I, C, f}) => { const Vp = Math.SQRT2 * Vrms - 2 * Vf; return [['V_peak (bridge, 2 V_F)', Vp, 'V'], ['Ripple ≈ I/(2fC)', I / (2 * f * C), 'V'], ['V_dc ≈ V_p − ripple/2', Vp - I / (4 * f * C), 'V']]; }},
  zener: {t: 'Zener regulator', in: [['Vin', 'V_in (V)', '12'], ['Vz', 'V_Z (V)', '5.1'], ['IL', 'Load (A)', '20m'], ['Iz', 'Min zener I (A)', '5m']], f: ({Vin, Vz, IL, Iz}) => { const R = (Vin - Vz) / (IL + Iz); return [['R_s = (V_in − V_Z)/(I_L + I_Z)', R, 'Ω'], ['P in R', (Vin - Vz) ** 2 / R, 'W'], ['Zener P (no load)', Vz * (Vin - Vz) / R, 'W']]; }},
  led: {t: 'LED series resistor', in: [['Vs', 'Supply (V)', '5'], ['Vf', 'LED V_F (V)', '2'], ['I', 'Current (A)', '20m']], f: ({Vs, Vf, I}) => [['R = (V_s − V_F)/I', (Vs - Vf) / I, 'Ω'], ['P in R', (Vs - Vf) * I, 'W'], ['LED power', Vf * I, 'W']]},
  bjt: {t: 'BJT switch / bias', in: [['Vcc', 'V_CC (V)', '12'], ['Rc', 'R_C (Ω)', '1k'], ['beta', 'β', '100'], ['Vb', 'Drive V (V)', '5'], ['Rb', 'R_B (Ω)', '10k']], f: ({Vcc, Rc, beta, Vb, Rb}) => { const Ib = Math.max(0, (Vb - 0.7) / Rb), Ic = Math.min(beta * Ib, (Vcc - 0.2) / Rc); return [['I_B', Ib, 'A'], ['I_C', Ic, 'A'], ['V_CE', Vcc - Ic * Rc, 'V'], ['Region', beta * Ib * Rc > Vcc - 0.2 ? 'saturation' : Ib > 0 ? 'active' : 'cutoff', '']]; }},
  mos: {t: 'MOSFET square law', in: [['K', 'K (A/V²)', '0.5m'], ['Vt', 'V_t (V)', '2'], ['Vgs', 'v_GS (V)', '4'], ['Vds', 'v_DS (V)', '5']], f: ({K, Vt, Vgs, Vds}) => { const ov = Vgs - Vt; const I = ov <= 0 ? 0 : Vds >= ov ? K * ov * ov : K * (2 * ov * Vds - Vds * Vds); return [['I_D', I, 'A'], ['Region', ov <= 0 ? 'cutoff' : Vds >= ov ? 'saturation' : 'triode', ''], ['g_m = 2K(v_GS − V_t)', ov > 0 ? 2 * K * ov : 0, 'S']]; }},
  heatsink: {t: 'Heat sink', in: [['P', 'Power (W)', '10'], ['Ta', 'T_ambient (°C)', '40'], ['Tj', 'T_j max (°C)', '150'], ['jc', 'θ_jc (°C/W)', '1.5'], ['cs', 'θ_cs (°C/W)', '0.5']], f: ({P, Ta, Tj, jc, cs}) => [['θ_sa needed ≤ (T_j − T_a)/P − θ_jc − θ_cs', (Tj - Ta) / P - jc - cs, '°C/W']]},
  relay: {t: 'Coil current', in: [['V', 'Coil V (V)', '12'], ['R', 'Coil R (Ω)', '400'], ['beta', 'Driver β', '100']], f: ({V, R, beta}) => { const I = V / R; return [['I = V/R', I, 'A'], ['Coil power', V * I, 'W'], ['Base current (×2 margin)', 2 * I / beta, 'A']]; }},
  mag: {t: 'Magnetic circuit', in: [['N', 'Turns', '200'], ['I', 'I (A)', '1'], ['l', 'Path length (m)', '0.2'], ['A', 'Area (m²)', '4e-4'], ['mur', 'μᵣ', '2000']], f: ({N, I, l, A, mur}) => { const R = l / (4e-7 * PI * mur * A), F = N * I / R; return [['Reluctance ℛ = l/(μA)', R, 'A/Wb'], ['Flux Φ = NI/ℛ', F, 'Wb'], ['B = Φ/A', F / A, 'T'], ['L = N²/ℛ', N * N / R, 'H']]; }},
  xfmr: {t: 'Ideal transformer', in: [['Vp', 'V_p (V)', '230'], ['Np', 'N_p', '1000'], ['Ns', 'N_s', '52'], ['Is', 'I_s (A)', '2']], f: ({Vp, Np, Ns, Is}) => [['V_s = V_p·N_s/N_p', Vp * Ns / Np, 'V'], ['I_p = I_s·N_s/N_p', Is * Ns / Np, 'A'], ['S = V_s·I_s', Vp * Ns / Np * Is, 'VA'], ['Z ratio (N_p/N_s)²', (Np / Ns) ** 2, '']]},
  motor: {t: 'Motor power', in: [['P', 'P_out (W)', '750'], ['V', 'V (V)', '400'], ['pf', 'cos φ', '0.8'], ['eta', 'η', '0.85'], ['ph', 'Phases (1 or 3)', '3'], ['n', 'Speed (rpm)', '1440']], f: ({P, V, pf, eta, ph, n}) => { const Pin = P / eta; return [['P_in', Pin, 'W'], ['Line current', Pin / ((ph === 3 ? Math.sqrt(3) : 1) * V * pf), 'A'], ['Torque T = P/ω', P / (2 * PI * n / 60), 'N·m']]; }},
  t555: {t: '555 astable', in: [['R1', 'R₁ (Ω)', '1k'], ['R2', 'R₂ (Ω)', '10k'], ['C', 'C (F)', '10u']], f: ({R1, R2, C}) => [['f = 1.44/((R₁+2R₂)C)', 1.44 / ((R1 + 2 * R2) * C), 'Hz'], ['Duty = (R₁+R₂)/(R₁+2R₂)', (R1 + R2) / (R1 + 2 * R2) * 100, '%'], ['t_high = 0.693(R₁+R₂)C', 0.693 * (R1 + R2) * C, 's'], ['t_low = 0.693·R₂·C', 0.693 * R2 * C, 's'], ['Monostable t = 1.1·R₁·C', 1.1 * R1 * C, 's']]},
  lm317: {t: 'LM317 output', in: [['R1', 'R₁ (Ω)', '240'], ['R2', 'R₂ (Ω)', '720']], f: ({R1, R2}) => [['V_out = 1.25(1 + R₂/R₁)', 1.25 * (1 + R2 / R1), 'V']]},
  buck: {t: 'Buck / boost duty', in: [['Vin', 'V_in (V)', '12'], ['Vo', 'V_out (V)', '5']], f: ({Vin, Vo}) => [['Buck D = V_out/V_in', Vo / Vin * 100, '%'], ['Boost D = 1 − V_in/V_out', (1 - Vin / Vo) * 100, '%']]},
  adc: {t: 'ADC / DAC', in: [['Vref', 'V_ref (V)', '5'], ['n', 'Bits', '10'], ['V', 'V_in (V)', '2.5']], f: ({Vref, n, V}) => [['LSB = V_ref/2ⁿ', Vref / 2 ** n, 'V'], ['Code = ⌊V/V_ref·2ⁿ⌋', Math.min(2 ** n - 1, Math.floor(V / Vref * 2 ** n)), '']]},
  ultra: {t: 'Ultrasonic distance', in: [['t', 'Echo time (s)', '5.8m'], ['T', 'Air T (°C)', '20']], f: ({t, T}) => { const v = 331.3 + 0.606 * T; return [['Speed of sound', v, 'm/s'], ['d = v·t/2', v * t / 2, 'm']]; }},
  antenna: {t: 'Antenna length', in: [['f', 'f (Hz)', '433M']], f: ({f}) => { const l = 299792458 / f; return [['λ = c/f', l, 'm'], ['Half-wave dipole ≈ 0.95·λ/2', 0.95 * l / 2, 'm'], ['Quarter-wave monopole ≈ 0.95·λ/4', 0.95 * l / 4, 'm']]; }},
  db: {t: 'Decibels', in: [['Pin', 'P_in (W)', '1m'], ['Pout', 'P_out (W)', '1']], f: ({Pin, Pout}) => [['Gain 10·log(P_out/P_in)', 10 * Math.log10(Pout / Pin), 'dB'], ['P_out', 10 * Math.log10(Pout / 1e-3), 'dBm']]},
  trace: {t: 'PCB trace width (IPC-2221, outer)', in: [['I', 'Current (A)', '2'], ['dT', 'Temp rise (°C)', '10'], ['oz', 'Copper (oz)', '1']], f: ({I, dT, oz}) => { const A = Math.pow(I / (0.048 * Math.pow(dT, 0.44)), 1 / 0.725), w = A / (1.378 * oz); return [['Area', A, 'mil²'], ['Width', w, 'mil'], ['Width', w * 0.0254, 'mm']]; }}
};

// ---------- parse ----------
const CATS = [], ALL = [];
let cur = null;
DATA.split('\n').forEach(line => {
  line = line.trim(); if (!line) return;
  if (line[0] === '#'){ cur = {name: line.slice(1).trim(), items: []}; CATS.push(cur); return; }
  const [name, desc, pl = '', calc = ''] = line.split('|').map(s => s.trim());
  let place = null, logic = false;
  if (pl === 'logic') logic = true;
  else if (pl){ const [t, ...kv] = pl.split(/\s+/), props = {}; kv.forEach(s => { const i = s.indexOf('='); const k = s.slice(0, i), v = s.slice(i + 1); props[k] = v === 'true' ? true : v === 'false' ? false : v; }); place = {t, props}; }
  const it = {name, desc, place, logic, calc: CALC[calc] ? calc : '', cat: cur.name};
  cur.items.push(it); ALL.push(it);
});

// ---------- panel ----------
const {$} = EC, esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const X = EC.esolve || null;
const pv = s => (X && X.parseVal ? X.parseVal(s) : parseFloat(s));
const fmt = (x, u) => typeof x === 'string' ? x : !isFinite(x) ? '—' : (u && X && X.unit && !/^(%|°C\/W|mil²?|mm|rpm|dB|dBm)$/.test(u) ? X.unit(x, u) : (Math.abs(x) >= 1e5 || (Math.abs(x) < 1e-3 && x) ? x.toExponential(3) : +x.toPrecision(5)) + (u ? ' ' + u : ''));
const TYPE = {R: 'resistor', C: 'capacitor', L: 'inductor', V: 'voltage source', SW: 'switch', D: 'diode', Q: 'BJT', M: 'MOSFET', POT: 'potentiometer', AM: 'ammeter', VM: 'voltmeter', FU: 'fuse', OA: 'op-amp', XF: 'transformer'};
const box = document.createElement('div');
box.id = 'clib'; box.className = 'clib'; box.hidden = true;
box.innerHTML = `<div class="clw" role="dialog" aria-label="Component library">
 <div class="clh"><b>Component Library</b><span class="mut" id="clcount"></span><input class="inp" id="clq" aria-label="Search components" placeholder="Search ${ALL.length} components…" autocomplete="off" spellcheck="false"><button class="btn sm" id="clx" aria-label="Close library">✕</button></div>
 <div class="clcats" id="clcats"></div>
 <div class="clb"><div class="cll" id="cll"></div><div class="cld" id="cld"></div></div>
</div>`;
document.body.appendChild(box);
let cat = '', pick = null;
const low = t => esc(t).replace(/\b([A-Za-zβτ])_(\w+)/g, '$1<sub>$2</sub>');
const tag = it => it.place ? '<i class="ctag sim">simulate</i>' : it.logic ? '<i class="ctag lg">logic</i>' : '' ;
function list(){
  const q = $('#clq').value.trim().toLowerCase();
  const items = ALL.filter(it => (!cat || it.cat === cat) && (!q || (it.name + ' ' + it.desc + ' ' + it.cat).toLowerCase().includes(q)));
  $('#clcount').textContent = `${items.length} shown · ${ALL.filter(i => i.place).length} can be simulated`;
  $('#cll').innerHTML = items.length ? items.map(it => `<button class="cli ${it === pick ? 'on' : ''}" data-i="${ALL.indexOf(it)}"><span>${esc(it.name)}</span>${tag(it)}${it.calc ? '<i class="ctag cc">calc</i>' : ''}</button>`).join('') : '<p class="mut" style="padding:8px">No match.</p>';
  $('#clcats').innerHTML = `<button class="clc ${!cat ? 'on' : ''}" data-c="">All</button>` + CATS.map(c => `<button class="clc ${cat === c.name ? 'on' : ''}" data-c="${esc(c.name)}">${esc(c.name)} <span class="mut">${c.items.length}</span></button>`).join('');
}
function detail(){
  const d = $('#cld'), it = pick;
  if (!it){ d.innerHTML = `<p class="mut">Pick a component to see what it does, typical values and its key formula. Parts marked <i class="ctag sim">simulate</i> can be placed in the circuit solver.</p>`; return; }
  let s = `<h3>${esc(it.name)}</h3><p class="mut" style="margin:0 0 6px">${esc(it.cat)}</p><p>${low(it.desc)}</p>`;
  if (it.place){
    const pr = it.place.props, info = Object.entries(pr).filter(([k]) => k !== 'lab0' && k !== 'look').map(([k, v]) => `${k} = ${esc(v)}`).join(', ');
    s += `<p class="mut">In the solver: ${TYPE[it.place.t] || it.place.t}${info ? ' — ' + info : ''}. Change any value in the part's panel after placing.</p><button class="btn pri" id="clplace">Place in Circuit</button>`;
  } else if (it.logic) s += `<button class="btn pri" id="cllogic">Open Logic Simulator</button>`;
  else s += `<p class="mut">Reference card — this part is not simulated in the DC circuit solver${it.calc ? '; use the calculator below' : ''}.</p>`;
  if (it.calc){
    const c = CALC[it.calc];
    s += `<div class="clcalc"><h4>${esc(c.t)}</h4><div class="clin">${c.in.map(([k, l, dv]) => `<label class="field"><span>${low(l)}</span><input class="inp" data-k="${k}" value="${esc(dv)}" autocomplete="off" spellcheck="false"></label>`).join('')}</div><div class="clout" id="clout"></div></div>`;
  }
  d.innerHTML = s; calc();
}
function calc(){
  const o = $('#clout'); if (!o || !pick || !pick.calc) return;
  const c = CALC[pick.calc], v = {};
  c.in.forEach(([k]) => { const e = box.querySelector(`[data-k="${k}"]`); v[k] = pv(e.value); });
  let r; try { r = c.in.some(([k]) => !isFinite(v[k])) ? null : c.f(v); } catch (e) { r = null; }
  o.innerHTML = r ? r.map(([l, x, u]) => `<div><span>${low(l)}</span> = <b>${fmt(x, u)}</b></div>`).join('') : '<span class="mut">Enter numbers (prefixes k, m, u, n, p, M work).</span>';
}
box.addEventListener('click', e => {
  if (e.target === box || e.target.closest('#clx')) return close();
  const c = e.target.closest('[data-c]'); if (c){ cat = c.dataset.c; list(); return; }
  const b = e.target.closest('[data-i]'); if (b){ pick = ALL[+b.dataset.i]; list(); detail(); if (innerWidth < 760) $('#cld').scrollIntoView({block: 'nearest'}); return; }
  if (e.target.closest('#clplace')){ const it = pick; close(); EC.go('elec'); EC.elec.arm(it.place.t, it.name, Object.assign({}, it.place.props)); return; }
  if (e.target.closest('#cllogic')){ close(); EC.go('circuit'); }
});
box.addEventListener('input', e => { if (e.target.id === 'clq') list(); else if (e.target.dataset.k) calc(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
function open(q){ box.hidden = false; if (q != null) $('#clq').value = q; list(); detail(); setTimeout(() => $('#clq').focus({preventScroll: true}), 0); }
function close(){ box.hidden = true; }
EC.lib = {open, close, show: it => { cat = ''; pick = it; open(''); const b = box.querySelector('.cli.on'); if (b) b.scrollIntoView({block: 'nearest'}); }, all: ALL, cats: CATS, calc: CALC};
})();
