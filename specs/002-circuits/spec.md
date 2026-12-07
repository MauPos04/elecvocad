# Circuits — specification

**Feature:** 002-circuits  
**Status:** Shipped in 1.0 on `master` (merge `1c60a53`). Some criteria are manual or partial; six are in 1.1 (four deferred plus the two priority-S items F2-US-14.5 and F2-US-22.1).  
**Source of detailed criteria:** [docs/ACCEPTANCE-PHASE2.md](../../docs/ACCEPTANCE-PHASE2.md) (104 items: 64 automated, 34 manual or partial, 4 deferred to 1.1, 2 priority-S items moved to 1.1).

## Product focus

Since 2026-12-07 circuits are the product ("circuit simulator with the EV-1 board and a 3D view"). The app opens in Circuit mode; on a first run it loads the Blink example on the EV-1 and starts the simulation.

**Phase B (planned, ROADMAP P-111…P-113):** 3D view of the circuit generated from the same circuit document with procedural three.js models (EV-1, breadboard, LED that glows when lit in the simulation, resistor with color bands, push button, potentiometer, servo, 9 V battery, wires), a 2D/3D toggle in Circuit mode, and a "Generate case" button for the EV-1 that exports an STL.

## Why

The same beginner who models a case should be able, in the same app and the same project file, to wire a breadboard, write a starter sketch, and see LEDs, motors, and the serial monitor respond — without installing a toolchain or sending code to a server.

## In scope (1.0)

- Mode switch **[3D | Circuit]** in the same app. One project file stores both documents.
- 830- and 400-point breadboards with real-world strip and rail connectivity; strip highlight on hover.
- Parts: resistor (editable value, color bands), colored and RGB LEDs, diode, 9 V / AA×1–4 / coin batteries, push button, slide switch, potentiometer, photoresistor, temperature sensor, buzzer, servo, DC motor, multimeter (V, A, Ω), and the **EV-1** board (ATmega328P).
- Wires by click or drag, 10 colors (keys 0–9), bends, move, rotate (R), duplicate, delete, undo/redo.
- Real-time DC simulation (Ctrl+Enter): LED light, overcurrent warning (> 20 mA), LED damage (≥ 100 mA for the rest of the session), shorts, floating pins, polarity, MCU pin overcurrent (> 40 mA). A pre-simulation "Check" panel.
- EV-1 programming: **Text** (Arduino C/C++ subset, Spanish errors with line numbers), **Blocks** and **Blocks + Text** (Blockly, Apache-2.0, same subset), or **Load firmware (.hex)** run with avr8js. Serial monitor with send. Export `.ino` and a parts list CSV.
- Eight original examples (LED + battery, series/parallel, blink, traffic light, button, pot → LED, servo, melody).
- Blink timing: `delay(1000)` is 0.5 Hz; `delay(500)` is 1 Hz ± 2% where specified.

## Out of scope (1.0) — planned for 1.1 or later

- Oscilloscope (F2-US-13.1, 13.2)
- Serial plotter (F2-US-16.6)
- Schematic view (F2-US-20.3)
- LCD 16×2 / LiquidCrystal (interpreter does not include that library)
- Debugger with breakpoints
- Two EV-1 boards simulated at once (F2-US-14.5; only the first runs, extras warn)
- Notes on the circuit canvas UI (F2-US-22.1; the model already has `notes`)
- micro:bit and other MCUs
- Optional avr-gcc WebAssembly toolchain (phase 2.2, separate package — ADR 0005)
- 3D-shape codeblocks (a later product phase, not this feature)

## Brand and documentation

- In the UI the board is "EV-1" or "EV-1 board (ATmega328P)". No Arduino name or logo in the UI (F2-US-25, `npm run check:brand`).
- README and docs may say the EV-1 is pin- and sketch-compatible with Arduino Uno (ATmega328P), always with the non-affiliation note. Exact wording is in the README and ADR 0004.
- Simulation does not certify real hardware. Component damage is session-only.

## Known partials

See the acceptance table. Among them: no "New → Circuit" entry in the project dialog (F2-US-01.1); deep equality after reopen (19.2); cross-browser file interchange (19.3); some visual polish (wire-preview tooltip, extra component drawing detail) may still be incomplete depending on the design-system merge.
