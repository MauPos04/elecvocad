# Circuits — tasks

Checkbox state is relative to the **1.0 release candidate on `main`** (2026-12-07). Temperature sensor and DC motor are in 1.0.

## Done (1.0 core)

- [x] Compiler spike and written decision (interpreter + `.hex` / avr8js)
- [x] Netlist and DC solver with educational alerts
- [x] 3D / Circuit switch, SVG canvas, palette, wires, inspector, undo, project save
- [x] EV-1 original artwork and pinout (D0–D13, A0–A5, power, RST, SDA/SCL, LEDs, USB-C, jack)
- [x] Interpreter, `.hex` loader, CodeMirror, serial monitor, line-numbered errors
- [x] Catalogue including multimeter, temperature sensor, and DC motor
- [x] Blockly Blocks / Blocks+Text / Text, C++ generation into the interpreter
- [x] Eight original examples
- [x] `.ino` and CSV export
- [x] Brand gate (`check:brand`) and F2-US-25 tests
- [x] Pre-simulation Check panel
- [x] Breadboard edge contrast token (`boardEdge`) used in the circuit UI as documented in milestones
- [x] Circuit colours read from theme tokens (`ThemeCircuits`), repainted on theme/scheme change; Blockly and CodeMirror themed
- [x] Circuits tab in the 3D catalogue opens the workspace and the LED / Blink / traffic-light examples

## Circuits refocus (2026-12-07)

- [x] Phase A: opens in Circuit mode, Blink example seeded and running on a first run; 3D catalogue reduced to box / cylinder / text; circuit-simulator README, tagline, description, `llms.txt`
- [ ] Phase B: 3D view of the circuit (procedural models: EV-1, breadboard, LED glow, resistor bands, push button, potentiometer, servo, 9 V battery, wires)
- [ ] Phase B: 2D/3D toggle in Circuit mode
- [ ] Phase B: "Generate case" for the EV-1 exporting STL

## Open, small (not blocking 1.0; candidates for 1.0.x / 1.1)

- [ ] F2-US-01.1 — "New → Circuit" entry in the project dialog
- [ ] F2-US-19.2 — deep restore comparison after reopen
- [ ] F2-US-19.3 — cross-browser file interchange check
- [ ] Wire-preview tooltip with net name (ghost wire and strip highlight already exist)
- [ ] Dedicated automated tests for DC motor and RGB LED where still only manual

## Deferred to 1.1

- [x] F2-US-13.1 / 13.2 — oscilloscope (1.1.0, `specs/004-transient-analysis`)
- [ ] F2-US-16.6 — serial plotter
- [ ] F2-US-20.3 — schematic view
- [ ] LCD 16×2 / LiquidCrystal support
- [ ] F2-US-14.5 — simulate two EV-1 boards at once
- [ ] F2-US-22.1 — notes UI on the circuit canvas

## Later

- [ ] Optional avr-gcc WASM package (phase 2.2, separate repo, license review — ADR 0005)
- [ ] micro:bit and other boards
- [ ] Worker if the main-thread budget is missed
