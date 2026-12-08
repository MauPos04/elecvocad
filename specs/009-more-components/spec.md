# More components: sensors, controls, semiconductors, logic and power — specification

**Feature:** 009-more-components  
**Release:** 1.6.0 (ROADMAP P-406)  
**Detailed criteria:** [docs/ACCEPTANCE-PHASE2.md](../../docs/ACCEPTANCE-PHASE2.md) rows F2-US-33.1 … 33.9.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decision:** [ADR 0016](../../docs/decisions/0016-component-models-1-6.md).

## Why

Learners hit the limits of the catalogue as soon as a project leaves the starter kit: a motion sensor for an alarm, a keypad for a lock, a regulator to power the board from a 9 V battery, a flip-flop or a counter in a digital lab, a strip of addressable LEDs. Each new part has to behave like the real one where it matters to a beginner (polarity, supply, ratings, pin order) and stay simple elsewhere.

## In scope

Every part has Spanish and English names and pin labels, a 2D drawing, its own procedural 3D model, a through-hole footprint for the PCB view, a schematic symbol (a box with pin names where no standard symbol is drawn), save and reopen, and at least one example or test circuit. Generic names in the UI; the usual family number (74HC74, CD4017, 7805 …) is shown only as a reference in the inspector.

- **Sensors** (live control in the inspector while the simulation runs):
  photodiode (photocurrent up to 50 µA in reverse bias), ambient light module (VCC/OUT/GND, phototransistor into 10 kΩ), flex sensor (25 kΩ flat → 100 kΩ bent), force sensor (open above 10 MΩ, about 10 kΩ / F[N], 200 Ω minimum), PIR motion module (VCC/OUT/GND, output high while the motion control is on), soil moisture module (VCC/GND/AOUT, voltage falls as moisture rises), tilt switch (closed upright), gas module (VCC/GND/DOUT/AOUT, 150 mA heater, DOUT goes low above the threshold), IR receiver (OUT/GND/VCC, active low) with a remote in the inspector that sends NEC-format frames with exact timing.
- **Passives and controls:** LED sizes of 3, 5 and 10 mm (property `size`; it changes the 3D lens and the footprint outline); capacitor type (ceramic or electrolytic, the latter with the reverse-voltage alert) chosen independently of the value; zener diode (2.7–12 V); DIP switch (4 or 8 positions, click to toggle); 4 × 4 keypad (rows R1–R4, columns C1–C4, press with the mouse); pin header (1 × 2 … 1 × 10, connector only).
- **Semiconductors:** P-channel MOSFET (TO-92 / TO-220, two pin orders); Darlington transistor (TO-220, B C E); dual comparator (DIP-8, open-collector outputs); optocoupler (DIP-4, LED and phototransistor, current transfer ratio 100 %); dual H-bridge (DIP-16, separate logic and motor supply, enable pins); voltage regulators 5 V (78xx type, IN-GND-OUT, 2 V dropout) and 3.3 V (1117 type, GND-OUT-IN, 1.1 V dropout) with a power alert; DPDT relay (two changeover contacts, 5 V or 12 V coil); dual timer (556 type, two 555 cells in DIP-14).
- **Logic (74HC / CD4000 families):** the existing AND, OR, NAND, NOR, XOR and inverter chips, plus Schmitt-trigger inverters (×6), dual D flip-flop with preset and clear, dual JK flip-flop with clear, octal transparent latch with output enable, dual 4-bit binary counter, decade Johnson counter with ten decoded outputs, 4-bit binary full adder, BCD to seven-segment latch/decoder/driver.
- **Outputs and power:** addressable RGB LEDs (one LED, stick of 8, ring of 12 or 16) driven by an own `LedStrip` class in the interpreter (`#include <LedStrip.h>`; begin, show, clear, setPixelColor, fill, setBrightness, numPixels, Color) and by the 800 kHz bit timing from a `.hex`; incandescent bulb (6 V or 12 V, glows with power); vibration motor; gear motor (speed in rpm with a ratio); four-digit seven-segment display (12 pins, multiplexed, common cathode or anode, persistence of vision from the time average); adjustable bench supply (0–30 V, current limit, constant-voltage / constant-current indicator); solar cell (0.5 V cell or 6 V panel, light slider); fruit battery (lemon or potato, 1–4 cells in series, high internal resistance).
- Examples: motion alarm (PIR + buzzer), keypad lock, 7805 from a 9 V battery, flip-flop / counter lab (555 clock into a 4017 chaser), BCD to seven segments, addressable LED ring rainbow, IR remote decoder on the serial monitor, four-digit counter.

## Acceptance

- **F2-US-33.1** Each sensor SHALL change its output with the inspector control during the run, with the documented law (resistance, current or voltage) within 2 %; the IR receiver SHALL output a NEC frame (9 ms low, 4.5 ms high, 32 bits of 562 µs low and 562 / 1687 µs high) that `pulseIn` measures exactly.
- **F2-US-33.2** The zener SHALL clamp at its voltage in reverse and conduct as a diode in forward; the DIP switch, keypad and tilt switch SHALL connect their contacts as drawn; the capacitor type SHALL decide the reverse-voltage alert.
- **F2-US-33.3** The P-channel MOSFET SHALL switch a load from the positive supply with VGS below −Vth; the Darlington SHALL have a gain of the order of β² in the active region and 1.1–1.7 V base–emitter (two junctions, rising with the current; the internal resistors keep it off at microampere base currents, as in the real part); the optocoupler SHALL pass about its CTR of the LED current with galvanic isolation (no shared net).
- **F2-US-33.4** The comparator SHALL pull its output low when IN− > IN+ and leave it open otherwise; the H-bridge SHALL drive a motor forward, backward and stop from its inputs and enable; the regulators SHALL hold 5 V / 3.3 V within 2 % above dropout, follow the input below it, and warn above 1.5 W dissipation.
- **F2-US-33.5** The flip-flops, latch, counters, adder and decoder SHALL follow their truth and state tables, on the right clock edge, with preset/clear/reset/enable taking priority as in the family; the DPDT relay and the 556 SHALL behave as two of their 1.2.0 counterparts.
- **F2-US-33.6** The addressable LEDs SHALL show the colours set by `setPixelColor` / `show` (interpreter) and by a WS2812-timed bit stream (`.hex` edges), chained in order; brightness SHALL scale them.
- **F2-US-33.7** The bulb, vibration motor and gear motor SHALL respond to their power; the bench supply SHALL switch from constant voltage to constant current at its limit; the solar cell and fruit battery SHALL show their open-circuit voltage and short-circuit current within 5 %.
- **F2-US-33.8** The four-digit display SHALL show a multiplexed number steadily (time-averaged segment brightness).
- **F2-US-33.9** All new parts SHALL have ES/EN names, 2D drawing, 3D model, footprint and schematic symbol; projects saved before 1.6.0 SHALL open unchanged; the examples SHALL run near real time.

## Moved to 1.7.0 (P-407)

- **I2C port expander and I2C character LCD:** they need the I2C bus in the interpreter and the `.hex` path, which P-407 adds.
- **Motor with encoder:** read with interrupts, which P-407 adds to the interpreter.

## Moved to 1.10.0 (P-410)

- **TO-126 package, DIP-600 widths and SMD packages:** they belong with the advanced PCB editor (SMD footprints, bottom-side parts).

## Simplifications

- Sensor laws are generic typical curves (own approximations), not a particular manufacturer's; the IR remote sends NEC frames only, without repeat codes, with its own key codes.
- The PIR output follows the motion control directly (no retrigger or hold-time potentiometer) and is high at the module supply.
- The interpreter does not run third-party LED-strip libraries; sketches that use one run from a `.hex` compiled elsewhere, where the WS2812 bit timing is decoded.
- Logic parts use the 1.2.0 device model: threshold at half the supply, 50 Ω outputs, edges seen between solver steps; no propagation delays, set-up or hold times, or fan-out limits.
- The regulator is an ideal series element with a fixed dropout and quiescent current; no thermal shutdown, ripple rejection or stability requirements on capacitors.
- Addressable LEDs accept colour data directly from the interpreter (no bit timing there) and decode the bit timing from a `.hex`; their supply current is a fixed 1 mA per LED (a resistive load on 5 V).
- Motors are resistive loads with a speed proportional to their voltage; no inertia, back-EMF or stall current model.
