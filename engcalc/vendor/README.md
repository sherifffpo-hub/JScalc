# Vendored libraries

| File | Library | Version | License |
|---|---|---|---|
| math.js | mathjs | 13 | Apache-2.0 |
| three.min.js | three.js (subset bundled with esbuild, global `THREE`) | 0.187.0 | MIT |
| three-sim.min.js | three.js (larger subset for the Arduino simulator, global `THREE3`, loaded only when the simulator opens) | 0.187.0 | MIT |
| nerdamer.min.js | nerdamer (symbolic algebra: solve, diff, integrate, factor) | 2.1.0 | Apache-2.0 |
| mathsteps.min.js | mathsteps by Socratic (step-by-step equation solving) | 0.2.0 | Apache-2.0 |
| tesseract/ | tesseract.js (on-device OCR for the timetable import: tesseract.min.js, worker.min.js, the LSTM wasm core with and without SIMD, English best_int data; loaded only when a picture is imported) | 7.0.0 (core 7, eng 4.0.0_best_int) | Apache-2.0 |
| pdfjs/ | pdf.js by Mozilla (pdf.min.mjs and pdf.worker.min.mjs: reads the text and draws the page of a PDF timetable; loaded only when a PDF is imported) | 6.5.438 | Apache-2.0 |
