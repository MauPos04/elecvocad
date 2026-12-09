# More components — tasks

Checkbox state is relative to `development` after the 1.6.0 merge (2026-12-07).

- [x] Spec, plan and ADR 0016 (generic models on the existing solver, own `LedStrip` class, NEC infrared timing, no new dependencies)
- [x] Catalogue, palette groups and variants for the 37 new part types; capacitor kind; LED sizes 3, 5 and 10 mm
- [x] Slide switch follows its live position during the simulation
- [x] P-channel MOSFET in the analog solver
- [x] Sensors: photodiode, ambient light, flex, force, PIR, soil, tilt, gas, IR receiver with remote (NEC frames, exact `pulseIn`)
- [x] Zener, DIP switch, keypad, pin header
- [x] Darlington, optocoupler, comparator, H-bridge, 5 V and 3.3 V regulators with power alert, DPDT relay, 556
- [x] Logic: Schmitt, D and JK flip-flops, latch, binary counter, Johnson counter, adder, BCD to seven-segment decoder
- [x] Outputs and power: addressable LEDs (interpreter `LedStrip` and WS2812 bit timing from a `.hex`), bulb, vibration and gear motors, four-digit display, bench supply, solar cell, fruit battery
- [x] 2D drawings, schematic symbols, procedural 3D models, through-hole footprints, ES/EN names and alerts
- [x] Eight examples (motion alarm, keypad lock, 7805 from a 9 V battery, 555 clock into a 4017 chaser, BCD to seven segments, addressable LED ring rainbow, IR remote decoder, four-digit counter)
- [x] Unit tests (`tests/unit/components16.test.ts`) and e2e (`e2e/components16.spec.ts`), screenshots in light and night, run times measured
- [x] Docs: acceptance rows F2-US-33, COMPLIANCE register, CHANGELOG, STATUS, ROADMAP, README (EN/ES), llms.txt
- [ ] I2C port expander, I2C character LCD and motor with encoder (P-407, need I2C and interrupts in the interpreter)
- [ ] TO-126 package, DIP-600 widths and SMD packages (P-410)
