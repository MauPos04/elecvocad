# More components: sensors, controls, semiconductors, logic and power — plan

Decision record: [ADR 0016](../../docs/decisions/0016-component-models-1-6.md).

## Modules

| Module | Role |
|---|---|
| `src/circuits/catalog.ts` | 37 new part types (sensors, zener, DIP switch, keypad, header, P-channel MOSFET, Darlington, comparator, optocoupler, H-bridge, regulator, DPDT relay, 556, Schmitt, flip-flops, latch, counters, adder, BCD decoder, addressable LEDs, bulb, vibration and gear motors, four-digit display, bench supply, solar cell, fruit battery): pins, bodies, defaults, search tags, palette groups (basic, sensors, semis, ics, logic, actuators, power) and pin filtering for the variable-pin parts (DIP switch, header). |
| `src/circuits/variants.ts` | Variants with generic typical values: zener voltages, regulators (5 V / 3.3 V, dropout, quiescent current, pin order), DIP switch and header sizes, strip sizes (1, 8, 12, 16), bulbs, gear ratios, solar and fruit cells, capacitor kind (auto / ceramic / electrolytic), LED sizes (3, 5, 10 mm), P-channel package and pin order; family numbers shown only as inspector references. |
| `src/circuits/sim/devices.ts` | Logic devices (Schmitt, D and JK flip-flops, latch, binary and Johnson counters, adder, BCD decoder), comparator, H-bridge stage, regulator, optocoupler output; generic chip with half-supply threshold or hysteresis, edge detection and memory. |
| `src/circuits/sim/circuit.ts` | Builder: sensor laws from the live controls, zener, Darlington, solar cell, fruit battery, bench supply with current limit, motors, bulb, four-digit display, keypad and DIP switch contacts, DPDT relay and dual timer as two devices in one part, regulator quiescent resistor; the slide switch follows its live position. |
| `src/circuits/sim/analog.ts` | MOSFET element with P-channel polarity. |
| `src/circuits/sim/peripherals.ts` | IR receiver with NEC frames as exact intervals on a board input (`pulseIn` measures them), remote keys and codes; addressable LED strip decoding the 800 kHz bit timing from pin edges and chaining through DOUT → DIN. |
| `src/circuits/sim/engine.ts`, `netlist.ts` | Wiring of the new peripherals and live controls into the run loop. |
| `src/circuits/mcu/` (`interp.ts`, `lexer.ts`, `parser.ts`) | Own `LedStrip` class for the interpreter (`#include <LedStrip.h>`), colours as 0xRRGGBB, brightness 0–255, `show()` sends green, red, blue bytes per LED. |
| `src/circuits/ui/draw.ts`, `schematic.ts` | 2D drawings and schematic symbols (a box with pin names where no standard symbol is drawn); inspector controls for sensors, remote, keypad and DIP switch. |
| `src/circuit3d/models/parts16.ts` (with `analog.ts`, `ics.ts`, `index.ts`) | Own procedural 3D models of the new parts; strip pixels and bulb glow. |
| `src/circuits/pcb/footprints.ts` | Generic through-hole footprints for the new parts (none for the bench supply); LED outline by size. |
| `src/circuits/i18n.ts`, `colors.ts`, `circuits.css`, `src/theme/` | ES/EN names, pin labels and alerts; colours of the new drawings from tokens. |
| `src/circuits/examples.ts` | Eight examples: motion alarm, keypad lock, 7805 from a 9 V battery, 555 clock into a 4017 chaser, BCD to seven segments, addressable LED ring rainbow, IR remote decoder on the serial monitor, four-digit counter. |

## Tests

- `tests/unit/components16.test.ts` — sensor laws, zener, DIP switch, keypad, tilt and capacitor kind, P-channel MOSFET, Darlington, optocoupler, comparator, H-bridge, regulators, truth and state tables of the logic parts, DPDT relay and 556, `LedStrip` in the interpreter and the bit timing from pin edges, NEC frames and `pulseIn`, bench supply CV/CC, solar and fruit, four-digit display, footprints, save and reopen, the eight examples.
- `e2e/components16.spec.ts` — palette and search, placing and wiring new parts, live controls during a run, remote and serial monitor, strip in 2D and 3D, PCB view with new footprints, English and night, example run times.
