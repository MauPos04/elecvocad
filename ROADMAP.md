# ROADMAP

Stable IDs. Do not renumber after other documents cite them. Status is one of: `planned`, `active`, `done`, `deferred`, `dropped`. Update this file when status or scope changes. Details live in `specs/` and `STATUS.md`. Criterion IDs (`F1-US-…`, `F2-US-…`) point to the acceptance tables in `docs/ACCEPTANCE.md` and `docs/ACCEPTANCE-PHASE2.md`.

## 1.0 public release

| ID | Item | Status | Notes |
|---|---|---|---|
| P-101 | 3D editor (core 1.0 behavior) | done | 152 criteria: 129 met, 18 partial, 5 not met (documented; see P-108). |
| P-102 | Circuits 1.0 (EV-1, breadboard, DC simulation, blocks, code, multimeter, temperature sensor, DC motor) | done | 104 criteria: 64 automated, 34 manual/partial, 6 moved to 1.1 (P-201…P-206). |
| P-103 | Taller de cobre design system | done | Default theme with night scheme; every colour in `src/theme/` (`npm run check:theme`); circuits read theme tokens. |
| P-104 | Official Muesca logo in `public/brand/` | done | Full kit (wordmark light/dark, icon, favicons, apple-touch); audited, see `docs/BRANDING.md`. |
| P-105 | Public documentation cleanup | done | Stale plans, acceptance headers, compliance, README screenshots and notices, `package.json` description, internal names removed. |
| P-106 | Circuit 1.0 leftovers | active | Done: Circuits entry in the 3D catalogue (open workspace + examples). Open, non-blocking: "New → Circuit" in the project dialog (F2-US-01.1), deep reopen comparison (F2-US-19.2), cross-browser file check (F2-US-19.3), wire-preview tooltip with net name, dedicated motor/RGB e2e. |
| P-107 | Release: CI, Pages workflow, hardening, secret scan, push only `main` | active | CI and Pages workflows, production CSP without `unsafe-eval`, test hooks hidden in production, gitleaks clean. Remaining: final independent QA on the exact release commit, then create the public repository and push `main` only (never `--all`). |
| P-108 | Accepted 1.0 gaps in the 3D acceptance table | deferred | Corner-handle scale, workplane-relative paste, per-face group colours, rotation angle overlay, formal fps numbers and similar partials — documented, not blocking. |

## Circuits refocus (post-1.0)

| ID | Item | Status | Notes |
|---|---|---|---|
| P-110 | Phase A: circuits-first app (opens in Circuit mode with Blink running), catalogue reduced to box / cylinder / text, circuit-simulator README, tagline, description and `llms.txt`, compliance check accepts GitHub and Actions authors | done | Branch `refocus/circuitos`. Old projects with hidden primitives still load. |
| P-111 | Phase B: 3D view of the circuit from the circuit document, procedural three.js models (EV-1, breadboard, LED that glows when lit in the simulation, resistor with color bands, push button, potentiometer, servo, 9 V battery, wires), 2D/3D toggle in Circuit mode | done | In `src/circuit3d/`. No third-party assets; models follow the same theme tokens. Acceptance criteria still to be written (Apollo). |
| P-112 | Phase B: "Generate case" button for the EV-1 that exports an STL enclosure | done | Reuses the box + cylinder-hole CSG and the STL exporter. |
| P-113 | Phase B: quick Argus smoke on every green milestone | planned | Short run, not a full QA. |

## 1.1

| ID | Item | Status | Notes |
|---|---|---|---|
| P-201 | Oscilloscope: waveform over time, Y autoscale and manual time base | done (1.1.0) | F2-US-13.1, F2-US-13.2; delivered with P-401 |
| P-202 | Serial plotter (graph numeric values from the serial monitor) | done (1.3.0) | F2-US-16.6 |
| P-203 | Schematic view generated from the netlist | done (1.2.0) | F2-US-20.3 |
| P-204 | LCD 16×2 / LiquidCrystal | done (1.3.0) | `LiquidCrystal` in the interpreter; 16×2 and 20×4 variants; own controller model and font |
| P-205 | Simulate two EV-1 boards at once, each with its own code | done (1.3.0) | F2-US-14.5. Up to four boards, TX → RX serial links (ADR 0012) |
| P-206 | Notes on the circuit canvas (N / Shift+N) | planned | F2-US-22.1 (priority S). The model already has `notes`; the UI is missing |
| P-207 | Dedicated touch mode | planned | F1-US-18.6 |
| P-208 | CSG on a worker thread | planned | F1-US-25.3 |
| P-209 | Large STL import within the 10 s target (500k triangles) | planned | F1-US-21.8; today about half a minute at 500k triangles |
| P-210 | Formal performance measurements on a reference machine | planned | F1-US-13.6, 19.8, 25.1, 25.2 |

## Phased plan 1.1.0 – 1.11.0 (chained, one phase at a time)

Each phase goes work branch → `development` with `npm run check`, build and the full Playwright suite green, screenshots in light and night, Spanish and English, old projects still opening, a performance check and the licence filter in `docs/COMPLIANCE.md`. Nothing goes to `main` without the founder's review. If one function is blocked (doubtful licence, no compatible emulator, not viable in a browser) it is left out with the reason written here, and the rest of the phase continues.

| ID | Version | Item | Status | Notes |
|---|---|---|---|---|
| P-401 | 1.1.0 | Time-domain simulation (transient), capacitor, inductor, NPN/PNP, N-MOSFET, signal generator, 2-channel oscilloscope (P-201); part variants (power rating, voltage rating, package, pin order) | done | ADR 0010, `specs/004-transient-analysis`. Branch `feature/v1.1.0-transient`. |
| P-402 | 1.2.0 | Schematic view from the netlist (P-203); logic gates, 555, op-amp, 74HC595-type shift register, 7-segment display, relay | done | `specs/005-schematic-and-ics`, ADR 0011. Branch `feature/v1.2.0-schematic-ics`. |
| P-403 | 1.3.0 | LCD 16×2 (P-204), several boards at once (P-205), serial plotter (P-202), ultrasonic sensor; evaluate another AVR on avr8js (e.g. ATtiny85) | done | `specs/006-lcd-boards-plotter`, ADR 0012. Branch `feature/v1.3.0-lcd-boards-plotter`. Also five starter tutorials (user request). ATtiny85: core feasible (spike test), part deferred to P-302 (ADR 0013). |
| P-404 | 1.4.0 | Bring back the 3D shapes the circuits refocus hid (sphere, cone, pyramid, wedge, roof, half sphere, torus, tube, paraboloid, polygon, star, heart, gear) | done | App still opens in Circuit mode. `specs/007-3d-shapes`, ADR 0014. Branch `feature/v1.4.0-3d-shapes`. Also five 3D examples that use every shape. |
| P-405 | 1.5.0 | Basic PCB editor: footprints, placement, two-layer tracks, outline, simple DRC, Gerber and Excellon export | done | `specs/008-pcb-editor`, ADR 0015. Branch `feature/v1.5.0-pcb`. Exports read back with `@tracespace/parser` (MIT, dev only); not verified by a board maker, so manufacturability is not claimed. Vias, pours, SMD, bottom-side parts and the 3D board view moved to P-410. |
| P-406 | 1.6.0 | Missing components. Sensors: photodiode, ambient light, flex, force, IR receiver with remote, PIR motion, soil moisture, tilt, gas. Passives and controls: polarised capacitor, zener, DIP switches, 4×4 keypad, pin header. Semiconductors: P-channel MOSFET, Darlington, comparators, optocoupler, H-bridge, 5 V and 3.3 V regulators, DPDT relay, dual timer. 74HC logic: NAND, NOR, AND, OR, XOR, inverters, Schmitt, D and JK flip-flops, latch, binary counter, Johnson counter, adder, 7-segment decoder, I2C expander. Outputs and power: addressable LEDs, light bulb, vibration motor, gear motor, motor with encoder, I2C LCD, 7-segment clock, adjustable supply, solar cell, lemon/potato battery | done | `specs/009-more-components`, ADR 0016. Branch `feature/v1.6.0-components`. 37 new part types, an own `LedStrip` class, NEC infrared remote, eight examples, LED sizes 3, 5 and 10 mm. Generic names in the UI; standard part numbers (555, 74HC595) only as identifiers. **Moved to P-407 and done there (1.7.0):** I2C port expander, I2C character LCD and motor with encoder (they needed I2C and interrupts in the interpreter). **Moved to P-410:** TO-126, DIP-600 widths and SMD packages. |
| P-407 | 1.7.0 | Debugging and instruments: breakpoints (also conditional), step, pause, variable values; logic analyser, pattern generator, counter/timer, I2C and SPI analysers, simple voltmeter and ammeter; interrupts, I2C and SPI in the interpreter | done | `specs/010-debug-instruments`, ADR 0017. Branch `feature/v1.7.0-debug-instruments`. Interrupts (D2 and D3), `Wire`, `SPI` and `LiquidCrystal_I2C` in the interpreter; line debugger with conditional breakpoints, step, pause and variables; logic analyser, pattern generator, frequency counter, I2C and SPI analysers, voltmeter and ammeter; six examples. Also delivers the three P-406 leftovers: the I2C port expander, the I2C character LCD and the motor with encoder. **Left out / not modelled:** hardware SPI for `.hex` programs; a logic-analyser or I2C-analyser waveform for I2C from a `.hex` (it records the transactions only); switch bounce; I2C clock stretching, 10-bit addresses and slave mode (`Wire.onReceive`, `Wire.onRequest`); breakpoints inside interrupt handlers and inside functions called from expressions are ignored; the debugger is not available for `.hex` programs; watchpoints. |
| P-408 | 1.8.0 | Analysis and schematic: DC sweep, frequency response (Bode), parameter sweep, exportable plots (noise and distortion only if viable); SPICE netlist import/export, reusable subcircuits, hierarchical sheets, configurable bill of materials | done | `specs/011-analysis-spice`, ADR 0018. Branch `feature/v1.8.0-analysis-spice`. «Análisis» dialog: DC sweep, small-signal AC / Bode (own nodal solver linearised at the operating point; gain in dB, phase, −3 dB corner) and parameter sweep, with SVG plots saved as CSV or SVG; SPICE netlist export (`.cir`, flattened, generic models) and import (R, C, L, V, D, Q, M, 0 V sources; the rest listed with its line number); subcircuits and hierarchical sheets (`port` and `subckt` parts, «Crear subcircuito», «Abrir hoja» with breadcrumb and its own undo, nesting up to depth 4, flattening for simulation, analyses, SPICE, BOM and PCB, block library in this browser); configurable bill of materials (reference designators, value, package, quantity, grouping, columns, CSV); three examples (Bode RC low-pass, DC sweep of an LED, two RC stages as subcircuits); the v1.7.0 I2C/SPI/encoder e2e test split into four. **Left out:** noise analysis (needs device noise models the simplified models do not have; the numbers would mislead); distortion / THD (the AC analysis is linear small-signal; harmonics would need a long periodic-steady-state transient plus an FFT, not viable with the piecewise-linear diodes of the educational models); SPICE import of `.subckt` definitions, PMOS, controlled sources (E/F/G/H), coupled inductors (K) and transient or AC command cards (reported and skipped); SPICE export of the EV-1 program and digital chips (no SPICE equivalent; listed as comments); PCB placement of a whole block as one footprint (its parts are placed one by one); editing a library block in place (insert it, edit it in the project, save it again). |
| P-409 | 1.9.0 | 3D editor: freehand drawing, extrude and revolve from lines and curves, measure, place on faces, quick group editing, more shapes (gears included), local version history, SVG for laser cutting; own-design block and brick views, 3MF export, code blocks that create 3D shapes (P-303) | planned | Block and brick views must have their own design, not the look of any toy or game brand. |
| P-410 | 1.10.0 | Advanced PCB: basic autorouter, copper pours, vias, rule areas, teardrops, 3D board view, enclosure from the outline, pick-and-place and IPC-D-356 netlist; evaluate STEP and document if not viable; SMD footprints and bottom-side parts left out of 1.5.0 | planned | Written from scratch; no code from GPL routers or editors. Also takes from P-406: TO-126 package, DIP-600 widths and SMD packages. |
| P-411 | 1.11.0 | Physics lab in the browser (gravity, materials, collisions, joints, motors, timeline, traces) with a permissively licensed engine; evaluate a micro:bit-type board and a Wi-Fi board | planned | Changes P-305 only for physics (ADR required). Boards only if an emulator with a compatible licence exists. |

**Part variants (rule for every phase).** Real parts come in several ratings, sizes and packages, and the pin order of the same part number changes between manufacturers. New parts get their variants where they matter (ratings that change limits, packages that change size, pins or footprint), with generic typical values in `src/circuits/variants.ts`, never copied from one manufacturer's tables. P-405/P-410 footprints follow the chosen package; P-406 (1.6.0) added LED sizes (3, 5, 10 mm), a capacitor kind, zener voltages, regulator outputs, strip sizes, bulb ratings and gear ratios; P-407 (1.7.0) added the expander chip and address pins, the LCD address and size, and the encoder gearbox and pulses (P-408 added no part variants); the other packages (TO-126, DIP-600 widths) and SMD move to P-410, where the PCB editor needs them.

Out of scope for all phases: accounts, cloud, classrooms, galleries and live collaboration (they need a server).

## Later

| ID | Item | Status | Notes |
|---|---|---|---|
| P-301 | Optional avr-gcc WASM toolchain as a **separate** package | planned | Phase 2.2, only on user request, license review required (`docs/FIRMWARE-COMPILE.md`, ADR 0005) |
| P-302 | micro:bit, ATtiny and other boards | planned | ATtiny85 evaluated in 1.3.0 (ADR 0013): the avr8js core runs it with the chip's register map, but there is no in-browser compiler for it, avr8js lacks USI, Timer1/PLL and its ADC mux, and the board pin model assumes the EV-1 supply. Needs P-301 or own peripherals. |
| P-303 | 3D-shape codeblocks | planned | Later product phase; distinct from the circuits Blockly editor that ships in 1.0 |
| P-304 | Cruise-to-face (F1-US-28) | deferred | Could; not scheduled |
| P-305 | Accounts, cloud, classrooms, galleries, physics simulation | dropped | Out of scope until a later explicit decision |
| P-306 | Simulation worker (if F2-US-23.2 stops holding on the main thread), 3D assemblies, lessons | planned | Ideas carried over from the circuits plan; not scheduled. Transients → P-401, ultrasonic sensor → P-403, debugger → P-407. |

## Next (for agents)

1. Acceptance criteria and the Argus smoke for phase B (P-111 notes, P-113), then the rest.
2. Suggested order for the 1.1 leftovers, unless `STATUS.md` says otherwise: P-206 → P-209, with P-106 leftovers as small fill-in tasks; the phased plan P-404 … P-411 comes first.
