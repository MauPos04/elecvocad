# Schematic view, logic and integrated circuits — specification

**Feature:** 005-schematic-and-ics  
**Release:** 1.2.0 (ROADMAP P-402, includes P-203 schematic view)  
**Detailed criteria:** [docs/ACCEPTANCE-PHASE2.md](../../docs/ACCEPTANCE-PHASE2.md) rows F2-US-20.3 and F2-US-28.1 … 28.7.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decision:** [ADR 0011](../../docs/decisions/0011-mixed-signal-devices.md).

## Why

After LEDs, resistors and transistors, a learner meets chips: logic gates, the 555 timer, the operational amplifier, a shift register to drive many LEDs from three pins, a seven-segment display and a relay to switch a bigger load. A schematic drawn from the same circuit shows what the breadboard hides: which pins are really connected.

## In scope

- **Schematic view** generated from the netlist: a third view next to 2D and 3D. Each part becomes a symbol of our own design; supply and ground nets become power symbols; the other nets are drawn as orthogonal lines between the pins. Breadboards disappear (they are only connections). Read-only; editing stays in 2D. Exportable as SVG.
- **Logic gates** in DIP-14 packages with the usual quad/hex pinouts: AND, OR, NAND, NOR, XOR (four 2-input gates) and NOT (six inverters). Generic names in the UI ("Puertas AND ×4 (DIP-14)"); the standard family number (74HC08 …) appears only as a reference in the inspector.
- **555 timer** (DIP-8): comparators at the CTRL voltage and half of it (internal 3 × 5 kΩ divider), SR latch, discharge transistor, reset, output stage.
- **Operational amplifier** (single, DIP-8 standard pinout): high gain, output limited to the supply rails, finite output resistance.
- **Shift register 74HC595-type** (DIP-16): serial in, shift clock, latch clock, output enable, clear, eight outputs and serial out. `shiftOut()` in the interpreter.
- **Seven-segment display** (one digit, 10 pins): common cathode or common anode (variant), colour (variant).
- **Relay** (SPDT): coil (5 V or 12 V variant) with resistance and inductance, contacts COM/NO/NC, pull-in and drop-out hysteresis; alert when a microcontroller pin drives the coil directly; flyback-diode hint.
- Examples: 555 astable blinker, op-amp non-inverting amplifier with the oscilloscope, shift register with eight LEDs, seven-segment counter, relay switching a lamp circuit, logic gate truth table with switches.

## Acceptance

- **F2-US-20.3** WHEN the user opens the schematic view, THE SYSTEM SHALL draw one symbol per non-breadboard part and connect every pin that shares a net; GND and supply nets SHALL use power symbols; the view SHALL update when the circuit changes.
- **F2-US-28.1** Gates: every 2-input combination SHALL give the truth table output; an unpowered chip SHALL not drive its outputs.
- **F2-US-28.2** 555 astable with R1, R2, C SHALL oscillate at 1.44 / ((R1 + 2·R2)·C) within 5 % and duty (R1 + R2)/(R1 + 2·R2) within 5 %.
- **F2-US-28.3** Op-amp: inverting gain −10 within 1 %, follower within 1 %, output clipped to the rails, comparator switches at the reference.
- **F2-US-28.4** Shift register: `shiftOut(MSBFIRST, 0b10110001)` followed by a latch pulse SHALL show that pattern on QA…QH; QH' SHALL carry the last bit out.
- **F2-US-28.5** Seven-segment: a common-cathode display SHALL light the segments whose anodes are driven high through resistors; a common-anode one the segments driven low.
- **F2-US-28.6** Relay: the contact SHALL close above pull-in and open below drop-out; driving the coil straight from a pin SHALL raise the pin-overcurrent alert.
- **F2-US-28.7** The 1.2.0 examples SHALL run at or near real time (×0.9 or better) on a desktop browser.

## Simplifications

- Logic chips: one threshold at half the supply, outputs as sources with a fixed output resistance, about 1 ns propagation per settling pass; no timing parameters, no fan-out limit beyond the output resistance.
- 555: comparators switch at the end of a time step (≤ 20 µs late), so very fast astables read slightly slow.
- Op-amp: no slew rate, no bandwidth limit, no offset or bias current; output saturates 0.1 V inside the rails.
- Relay: contacts switch instantly (no bounce); coil as R + L; pull-in at 75 % and drop-out at 25 % of the rated coil current.
- Op-amp output current is drawn from the ground reference, not from the supply pins (the supplies only see a 100 kΩ quiescent load).
- Seven-segment display: no per-segment damage model (over-current raises the LED alert for the whole display).
- `shiftIn()` raises the clock before it reads, as the board library does; with a 595 the first bit read is therefore bit 6.
- Schematic: automatic placement keeps the breadboard arrangement as far as symbols do not overlap; no manual editing. Since 1.11.1 the wires are routed on a 0.05 in grid around symbols, pins and power glyphs (A* with bend and crossing costs; lines of different nets cross only at right angles and never overlap), ground and supply glyphs point away from their symbol, and only the board pins that another part uses are drawn, on the side of their partners. Checked on every example and tutorial by `tests/unit/schematic1111.test.ts`.
