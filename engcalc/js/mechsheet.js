/* The formula summary of every Machine Design lesson: what you need on one or two pages, ready to print. EC.mechsheet = {SHEET, html, page}.
   SHEET[topic] = [[group, [name, line, line…]…]…]; `html(topic, line, text)` builds it for the lesson and for the PDF files in pdf/,
   which `node tools/make-sheets.js` writes from the same data. No DOM. */
(function(root){
'use strict';
const NODE = typeof module !== 'undefined' && module.exports;
const SHEET = {
screw: {sym: 'W load · F force along the thread · D mean diameter · L lead · p pitch · α helix angle · φ friction angle · R handle radius', G: [
 ['Angles', ['Friction angle', 'tan φ = μ'], ['Helix angle', 'tan α = L/(π D)'], ['Lead', 'L = number of starts × p'], ['Inclined flanks', 'μ′ = μ/cos β'], ['', 'β = half the thread angle']],
 ['Block on a plane at θ', ['Push up', 'F = W tan(φ + θ)'], ['Push down', 'F = W tan(φ − θ)'], ['Slides alone', 'θ > φ']],
 ['Screw', ['Torque to raise', 'T = W (D/2) tan(φ + α)'], ['Torque to lower', 'T = W (D/2) tan(φ − α)'], ['Effort on the handle', 'F_E = T/R'], ['Force ratio', 'FR = W/F_E'], ['Velocity ratio', 'VR = (2 π R)/L'], ['Efficiency, raising', 'η = FR/VR', 'η = tan α/tan(φ + α)'], ['Efficiency, lowering', 'η = tan α/tan(φ − α)']],
 ['Self-locking', ['Condition', 'φ ≥ α', 'μ ≥ L/(π D)'], ['Then', 'η < 50 %']]], tip: ['Turnbuckle: two threads, so twice the torque.', 'Load in kg: multiply by 9.81 to get newtons.']},
fits: {sym: 'ES, EI hole deviations · es, ei shaft deviations · IT tolerance · D geometric mean of the size step', G: [
 ['Sizes', ['Tolerance', 'IT = largest size − smallest size'], ['Hole', 'EI = ES − IT'], ['Shaft', 'ei = es − IT'], ['H hole', 'EI = 0'], ['h shaft', 'es = 0']],
 ['Clearance and interference', ['Largest clearance', 'C_max = hole max − shaft min'], ['Smallest clearance', 'C_min = hole min − shaft max'], ['Largest interference', 'I_max = shaft max − hole min'], ['Smallest interference', 'I_min = shaft min − hole max']],
 ['Tolerance unit', ['Mean size', 'D = √(D₁ × D₂)'], ['Unit, in µm', 'i = 0.45 ∛D + 0.001 D'], ['IT6, IT7, IT8, IT9', '10i, 16i, 25i, 40i'], ['IT5, IT10, IT11', '7i, 64i, 100i']],
 ['Shaft deviations, in µm', ['e', 'es = −11 D^{0.41}'], ['f', 'es = −5.5 D^{0.41}'], ['g', 'es = −2.5 D^{0.34}'], ['m', 'ei = IT7 − IT6'], ['n', 'ei = 5 D^{0.34}'], ['p', 'ei = IT7 + 0 to 5']],
 ['Letters with H', ['Clearance', 'a to h'], ['Transition', 'j, k, m, n'], ['Interference', 'p to z']],
 ['Common fits', ['Press', 'H7/p6, H7/s6'], ['Push', 'H7/k6'], ['Sliding', 'H7/h6'], ['Close running', 'H7/g6'], ['Normal running', 'H7/f7']],
 ['Geometry', ['Angle of a tolerance', 'tan θ = t/L'], ['Shaft or peg', 'MMC = largest, LMC = smallest'], ['Hole', 'MMC = smallest, LMC = largest']]], tip: ['Form needs no datum. Orientation, location and run-out always need one.', 'Frame: symbol, tolerance (Ø for a cylinder), datum.']},
rough: {sym: 'R_a mean roughness · R_t peak to valley · L sampling length · h distance from the mean line', G: [
 ['Numbers', ['Mean roughness', 'R_a = (h₁ + h₂ + … + h_n)/n'], ['Exact', 'R_a = (1/L) × ∫ |h| dx'], ['Peak to valley', 'R_t = highest peak − lowest valley']],
 ['Grades, R_a in µm', ['N12, N11, N10', '50, 25, 12.5'], ['N9, N8, N7', '6.3, 3.2, 1.6'], ['N6, N5, N4', '0.8, 0.4, 0.2'], ['N3, N2, N1', '0.1, 0.05, 0.025']],
 ['Places round the symbol', ['a', 'R_a or grade N'], ['b', 'process or coating'], ['c', 'sampling length'], ['d', 'lay'], ['e', 'machining allowance'], ['f', 'other roughness, in brackets']],
 ['Lay', ['=', 'parallel to the view'], ['⊥', 'perpendicular to it'], ['X', 'crossed'], ['M', 'many directions'], ['C', 'circular'], ['R', 'radial']],
 ['The three ticks', ['Plain', 'any process'], ['With a bar', 'must be machined'], ['With a circle', 'must not be machined']]], tip: ['Remember N7 = 1.6 µm. One grade up doubles it, one grade down halves it.']},
spring: {sym: 'W load · D mean diameter · d wire · C index · n active turns · n′ all turns · δ deflection · k stiffness · G shear modulus', G: [
 ['Geometry', ['Index', 'C = D/d'], ['Outer, inner', 'D_o = D + d', 'D_i = D − d'], ['Squared and ground', 'n′ = n + 2'], ['Solid length', 'L_S = n′ d'], ['Free length', 'L_F = n′ d + δ_max + 0.15 δ_max'], ['Pitch', 'p = L_F/(n′ − 1)'], ['Tension spring', 'L_F = n d + (n − 1)']],
 ['Stress', ['Torque on the wire', 'T = W × (D/2)', 'T = (π/16) τ d³'], ['Shear only', 'K_s = 1 + 1/(2 C)'], ['Wahl', 'K = (4C − 1)/(4C − 4) + 0.615/C'], ['Largest stress', 'τ = K × (8 W D)/(π d³)', 'τ = K × (8 W C)/(π d²)']],
 ['Deflection', ['Deflection', 'δ = (8 W D³ n)/(G d⁴)', 'δ = (8 W C³ n)/(G d)'], ['Stiffness', 'k = W/δ', 'k = (G d⁴)/(8 D³ n)']],
 ['Ends', ['Plain', 'n′ = n, L_S = (n + 1) d'], ['Ground', 'n′ = n, L_S = n d'], ['Squared', 'n′ = n + 2, L_S = (n + 3) d'], ['Squared and ground', 'n′ = n + 2, L_S = (n + 2) d']],
 ['Clutch', ['Torque', 'T = (p A − F_springs) μ r'], ['Room', 'L_free − δ > L_solid']]], tip: ['Static load: K_s is enough. Changing load: use K.', 'After finding d take the next SWG wire, then D = C d.', 'Round n up.']},
rivet: {sym: 'd hole or rivet diameter · t plate · p pitch · b width · n rivets in one pitch · e distance of the load from G · l distance from G', G: [
 ['Distances', ['Unwin', 'd = 6 √t'], ['Pitch, structures', 'p = 3d + 5 mm'], ['Margin', 'm = 1.5 d'], ['Hole', 'rivet + 1.5 mm']],
 ['Strength of one pitch', ['Tearing', 'P_t = (p − d) t σ_t'], ['Shear, single', 'P_s = n (π/4) d² τ'], ['Shear, double', 'P_s = n × 2 × (π/4) d² τ'], ['Crushing', 'P_c = n d t σ_c'], ['Solid plate', 'P = p t σ_t'], ['Efficiency', 'η = (least of P_t, P_s, P_c)/(p t σ_t)']],
 ['Diamond joint', ['Largest pull', 'P_t = (b − d) t σ_t'], ['One rivet, double shear', 'P_s = 1.75 (π/4) d² τ'], ['Number of rivets', 'n = P_t/(least of P_s, P_c)'], ['Section 1', '(b − d) t σ_t'], ['Section 2', '(b − 2d) t σ_t + 1 rivet'], ['Section 3', '(b − 3d) t σ_t + 3 rivets'], ['Efficiency', 'η = least/(b t σ_t)'], ['Straps', 'one: 1.25 t, two: 0.75 t each']],
 ['Eccentric load', ['Centre', 'x̄ = (Σ x)/n', 'ȳ = (Σ y)/n'], ['Direct', 'P_s = P/n'], ['From the moment', 'F = (P e l)/(Σ l²)'], ['Together', 'R = √(P_s² + F² + 2 P_s F cos θ)'], ['Diameter', 'R = (π/4) d² τ']]], tip: ['F is at 90° to the line from G to the rivet.', 'Butt joint: count only the rivets on one side.']},
bolt: {sym: 'P_ex outside load · P_r residual load · P_i initial tension · C_b, C_j stiffness · A_c core area · T₁ thread torque · n safety factor', G: [
 ['Quick sizes', ['Core', 'd_c = 0.85 d'], ['Head, nut', '0.7 d, 0.8 d'], ['Across flats, washer', '2 d'], ['Clearance hole', '1.1 d'], ['Grade 8.8', 'σ_u = 800 MPa', 'σ_y = 640 MPa']],
 ['Loads', ['Largest', 'P_max = P_ex + P_r'], ['Initial tension', 'P_i = P_r + P_ex × C_j/(C_b + C_j)'], ['From P_i', 'P_max = P_i + P_ex × C_b/(C_b + C_j)']],
 ['Stiffness', ['One part', 'C = (E A)/L'], ['In a row', '1/C = 1/C₁ + 1/C₂ + …']],
 ['Tightening torque', ['Helix', 'tan α = p/(π d_m)'], ['Thread', 'T₁ = P_i (d_m/2) × (μ′ + tan α)/(1 − μ′ tan α)'], ['', 'μ′ = μ/cos 30°'], ['Under the head', 'T₂ = P_i r_m2 μ', 'r_m2 = (1.5 d + (d + 2))/4'], ['Total', 'T = T₁ + T₂']],
 ['Assembly stress', ['Pull', 'σ = P_i/A_c'], ['Twist', 'τ = (16 T₁)/(π d_c³)'], ['Together', 'τ_comb = √((σ/2)² + τ²)'], ['Must be below', 'τ_all = (0.6 σ_y)/n']],
 ['Working stress', ['Condition', 'P_max ≤ (σ_y/n) A_c']],
 ['Outside load', ['Wall bracket', 'P_ex = F₂/2 + W/(μ n)'], ['Under a ceiling', 'P_ex = F₂/2 + W/n'], ['Moments, F of a row', 'W L = F₁ L₁ + F₂ L₂', 'F₁/L₁ = F₂/L₂'], ['Pressure vessel', 'P_ex = (p A)/n'], ['Load in the plane', 'P_ex = R_max/μ'], ['Round base', 'M = (F₁/l₁) Σ l²']],
 ['Soderberg', ['Mean, variable', 'F_m = (F_max + F_min)/2', 'F_v = (F_max − F_min)/2'], ['Safety', '1/n = σ_m/σ_y + σ_v/σ_e'], ['Endurance', 'σ_e = 0.5 σ_u']]], tip: ['Joint opens when P_r = 0.', 'Solve for σ_y, then take the next grade.', 'Find the tilting edge first.']},
weld: {sym: 's size (leg) · t throat · l length · d rod diameter · T torque · M bending moment · J polar moment · Z section modulus', G: [
 ['Throat', ['Throat', 't = s sin 45°', 't = 0.707 s'], ['Area', 'A = 0.707 s l']],
 ['Fillet welds', ['One transverse', 'P = 0.707 s l σ_t'], ['Two transverse', 'P = 1.414 s l σ_t'], ['Two parallel', 'P = 1.414 s l τ'], ['One transverse, two parallel', 'P = 0.707 s l₁ σ_t + 1.414 s l₂ τ']],
 ['Rod welded all round, torsion', ['J', 'J = (π t d³)/4'], ['On the leg', 'τ = (2 T)/(π t d²)'], ['Largest', 'τ_max = (2.83 T)/(π s d²)']],
 ['Rod welded all round, bending', ['Z', 'Z = (π t d²)/4'], ['On the leg', 'σ_b = (4 M)/(π t d²)'], ['Largest', 'σ_b = (5.66 M)/(π s d²)']],
 ['Two long welds, torsion', ['J', 'J = (t l³)/6'], ['With t', 'τ = (3 T)/(t l²)'], ['Largest', 'τ_max = (4.242 T)/(s l²)']],
 ['Butt welds', ['Single V', 'P = t l σ_t'], ['Double V', 'P = (t₁ + t₂) l σ_t']],
 ['Eccentric load', ['Direct', 'τ₁ = P/(t Σ l)'], ['J of the group', 'J = t Σ(l³/12 + l x²)'], ['Turning', 'τ₂ = (P e r)/J'], ['Together', 'τ = √(τ₁² + τ₂² + 2 τ₁ τ₂ cos θ)']],
 ['Stress concentration', ['Reinforced butt', '1.2'], ['Transverse toe', '1.5'], ['End of parallel', '2.7'], ['T-butt corner', '2.0']]], tip: ['Add 12.5 mm to each calculated length.', 'Changing load: divide the allowable stress by the factor.', 'Symbol below the line: arrow side. Above: other side.']},
stress: {sym: 'F force · M bending moment · T torque · Z section modulus · J polar moment · K_t concentration factor · n safety factor', G: [
 ['Simple stresses', ['Pull', 'σ = F/A'], ['Bending', 'σ = M/Z'], ['Torsion', 'τ = (T r)/J'], ['Shear', 'τ = V/A']],
 ['Round bar', ['Z', 'Z = (π d³)/32'], ['J', 'J = (π d⁴)/32'], ['Bending', 'σ = (32 M)/(π d³)'], ['Torsion', 'τ = (16 T)/(π d³)']],
 ['Together', ['Principal', 'σ₁,₂ = (σ_x + σ_y)/2 ± √(((σ_x − σ_y)/2)² + τ²)'], ['Shaft', 'τ_max = √((σ/2)² + τ²)'], ['Von Mises', 'σ′ = √(σ² + 3 τ²)']],
 ['Safety', ['Maximum shear', 'n = σ_y/(2 τ_max)'], ['Von Mises', 'n = σ_y/σ′'], ['Concentration', 'σ_max = K_t σ₀']]], tip: ['Use N and mm everywhere: the stress comes out in MPa.']},
coupling: {sym: 'T torque · d shaft diameter · w, h, l width, height and length of the key · D₁ bolt circle · d_b bolt diameter · n bolts', G: [
 ['Key', ['Force', 'F = (2 T)/d'], ['Shear', 'τ = F/(w l)'], ['Crushing', 'σ_c = F/((h/2) l)']],
 ['Sleeve coupling', ['Outer diameter', 'D = 2 d + 13 mm'], ['Length', 'L = 3.5 d']],
 ['Flange coupling', ['Force on a bolt', 'F = (2 T)/(D₁ n)'], ['Bolt', 'τ = (4 F)/(π d_b²)']],
 ['Shaft', ['Torsion', 'τ = (16 T)/(π d³)'], ['Power', 'T = (60 P)/(2 π N)']]], tip: ['The key is the weak part on purpose.']},
std: {sym: 'd outside diameter · p pitch · H height of the full triangle', G: [
 ['Metric thread', ['Triangle', 'H = 0.866 p'], ['Pitch diameter', 'd₂ = d − 0.6495 p'], ['Core of the bolt', 'd₃ = d − 1.2269 p'], ['Hole of the nut', 'D₁ = d − 1.0825 p'], ['Tap drill', 'd − p']],
 ['How to write it', ['Bolt', 'M d × L × b'], ['Stud', 'M d × L × b × b₁'], ['Fine pitch', 'M12 × 1.25']]], tip: ['No pitch written: it is the coarse one.']}
};
const NAMES = {screw: 'Power screws', fits: 'Limits, fits and geometrical tolerances', rough: 'Surface roughness', spring: 'Springs', rivet: 'Riveted joints', bolt: 'Bolted joints', weld: 'Welded joints', stress: 'Stresses in machine parts', coupling: 'Keys and couplings', std: 'Threads and standard parts'};
// the drawings on the printed page
const PICS = {screw: ['helix', 'jack'], fits: ['limits', 'zones'], rough: ['profile', 'rsym'], spring: ['springL', 'sTwist'], rivet: ['rterms', 'loz'], bolt: ['boltA', 'loadext'], weld: ['wTor', 'wBen', 'wTeeT', 'fillet'], stress: ['step'], coupling: ['key', 'flange'], std: ['thGeo']};
const html = (t, line, txt) => SHEET[t].G.map(([g, ...R]) => `<section class="fsg"><h4>${txt(g)}</h4>${R.map(([n, ...L]) => `<div class="fsr"><span>${txt(n)}</span><div>${L.map(x => `<div>${/^[A-Z]\d+\//.test(x) ? txt(x) : line(x)}</div>`).join('')}</div></div>`).join('')}</section>`).join('') + `<section class="fsg fst"><h4>Remember</h4><ul>${SHEET[t].tip.map(x => `<li>${txt(x)}</li>`).join('')}</ul></section>`;
const api = {SHEET, NAMES, PICS, html};
if (NODE) module.exports = api; else root.EC.mechsheet = api;
})(typeof window !== 'undefined' ? window : globalThis);
