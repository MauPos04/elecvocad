---
status: accepted
date: 2026-12-07
---

# Component models for 1.6.0: generic devices on the existing solver, own LED-strip API, NEC infrared timing

## Context and Problem Statement

P-406 asks for the components the catalogue was missing: sensors, passives and controls, semiconductors, 74HC logic, outputs and power (37 new part types). They must behave like the real part where it matters to a beginner (polarity, supply, ratings, pin order) and stay simple elsewhere. The licence rules forbid manufacturer SPICE files and third-party code, the app has no backend, and the interpreter has no libraries: an addressable-LED strip needs a way to be driven from a sketch and from a compiled `.hex`. Two P-406 items need I2C or interrupts in the interpreter and are not possible yet.

## Considered Options

* Take manufacturer models (SPICE files, library sources) for each part
* Own generic models built from published equations and typical values, on the 1.1.0 solver and the 1.2.0 device layer
* Support only the interpreter (no bit timing) for addressable LEDs, or bundle a third-party LED-strip library
* An own small `LedStrip` class in the interpreter plus decoding of the strip's bit timing from pin edges for `.hex` programs

## Decision Outcome

Chosen option: **own generic models on the existing solver and device layer, an own `LedStrip` class, and NEC timing for the infrared remote.** No dependency is added.

* **Logic devices** (Schmitt inverters, D and JK flip-flops, latch, counters, Johnson counter, adder, BCD decoder) reuse the 1.2.0 device model (ADR 0011): inputs read against half the supply, outputs of 50 Ω, evaluated between solver steps. The Schmitt inverter uses hysteresis at 40 % and 60 % of the supply. Flip-flops and counters work on the clock edge with preset, clear, reset and enable taking priority as in the family function tables. A level present at switch-on is not an edge. There are no propagation delays, set-up or hold times.
* **Comparator** (dual, DIP-8): open-collector output; about 20 Ω to ground when IN− > IN+, open otherwise.
* **H-bridge** (dual, DIP-16): four half-bridges with separate logic and motor supply and enable pins; an output is 1.2 V below the motor supply when high and 0.4 V above ground when low, with clamp diodes.
* **Regulators** (5 V 78xx-type, 3.3 V 1117-type): an ideal series source set so that OUT = min(Vout, VIN − dropout), with a fixed dropout (2 V and 1.1 V) and a quiescent-current resistor; a power alert above 1.5 W or 1.5 A. No thermal shutdown or capacitor stability model.
* **Optocoupler:** the LED is a diode; a current source into the internal base node of the output transistor carries CTR · I(LED) / β (CTR 100 %), so the collector current follows the LED current and saturates like the transistor. No shared net: the isolation is real in the netlist.
* **Darlington:** two bipolar transistors of the 1.1.0 model with internal base–emitter resistors, giving a gain of the order of β² in the active region and 1.1–1.7 V base–emitter; at microampere base currents the 120 Ω resistor keeps the output transistor off, as in the real part.
* **P-channel MOSFET:** the existing MOSFET element gains a polarity (square law with the signs reversed); package and pin-order variants as for the N-channel part.
* **Bench supply:** a current source into an internal node clamped at the set voltage; past the current limit the clamp opens and the output becomes a constant-current source, which also drives the CV/CC indicator. It is off-board (no footprint).
* **Solar cell:** a photocurrent source (proportional to the light control) in parallel with a junction diode, one cell of 0.5 V or twelve in series (panel of about 6 V).
* **Fruit battery:** a source with a series resistance per cell (lemon 0.95 V and 800 Ω, potato 0.85 V and 2 kΩ), one to four cells in series.
* **Sensors:** each follows a documented generic law set by a live control (photodiode current up to 50 µA in reverse, ambient-light module with a phototransistor into 10 kΩ, flex 25 kΩ → 100 kΩ, force about 10 kΩ / F with 200 Ω minimum and open above 10 MΩ, soil, tilt, gas with heater and threshold output, PIR output while the motion control is on). The curves are own approximations of typical behaviour, not a manufacturer's.
* **Motors, bulb, four-digit display:** resistive loads with a speed or brightness proportional to the power; the four-digit display lights each digit while its common is driven and shows the time average, so a multiplexed number looks steady.
* **Addressable LEDs:** an own `LedStrip` class in the interpreter (`#include <LedStrip.h>`; `LedStrip name(count, pin)`; `begin`, `show`, `clear`, `setPixelColor` with 2 or 4 arguments, `getPixelColor`, `fill`, `setBrightness`, `getBrightness`, `numPixels`, `Color`) with its own API; no third-party strip library is loaded or emulated by name. The strip's DIN must be wired directly to the board pin for interpreter data. For a `.hex` program the strip decodes the 800 kHz bit timing from the pin edges (a high of 0.6 µs or more is a 1; a low of 50 µs or more latches the frame) and passes the bytes beyond its own LEDs to the next strip through DOUT → DIN.
* **Infrared remote:** the receiver module (active low) is driven by a remote in the inspector that sends NEC-format frames: a 9 ms mark, a 4.5 ms space, 32 bits LSB first (address, inverted address, command, inverted command) of 562.5 µs marks followed by 562.5 µs (0) or 1687.5 µs (1) spaces, and a stop mark. Keys 0–9, OK, the four arrows, ✱ and # use own command codes 0x00–0x10 with address 0x00. There are no repeat codes. Like the ultrasonic echo (ADR 0012) the frame is a list of exact intervals on a board input, and while the pin is held `pulseIn` measures them exactly.
* **Capacitor kind:** a new property (automatic, ceramic, electrolytic) decides polarity and the reverse-voltage alert; automatic keeps the 1.0–1.5 behaviour (electrolytic from 1 µF).
* **Slide switch:** it now follows its live position while the simulation runs (before 1.6.0 a toggle during a run had no electrical effect until restart).
* **Footprints and models:** every new part, except the bench supply, gets a generic through-hole footprint from common package measurements; every part gets its own procedural 3D model and a schematic symbol. LED sizes of 3, 5 and 10 mm are added as a variant. The I2C port expander, the I2C character LCD and the motor with encoder move to 1.7.0 (P-407), which adds I2C and interrupts to the interpreter; TO-126, DIP-600 widths and SMD packages move to 1.10.0 (P-410) with the advanced PCB.
* **Licences.** All models are own approximations from published equations and generic typical values; no manufacturer SPICE file, no library footprint or symbol, no logo. Standard family numbers (555/556, 7805, 1117, 74HC74, 74HC107, 74HC573, 74HC393, CD4017, 74HC283, 4511-type, LM393-type, PC817-type, L293D-type, TIP120-type) appear only as references in the inspector.

### Consequences

* Good, because no dependency, licence or backend is added and old projects open unchanged (new part types and properties are optional).
* Good, because the new logic and power parts reuse the 1.1.0 and 1.2.0 solver paths, so their cost stays low and the tests can pin them to truth tables and closed-form values.
* Good, because the interpreter and a compiled `.hex` drive the same strip model, so one example works for both.
* Bad, because the models are generic: no propagation delays, no thermal behaviour, no inertia or back-EMF in motors, no PIR hold time. Real parts differ in the details.
* Bad, because sketches that use a third-party LED-strip library do not run in the interpreter; they run from a compiled `.hex`.
* Neutral, because the infrared frame carries own key codes and no repeat codes; a sketch written for another remote needs its codes changed.
