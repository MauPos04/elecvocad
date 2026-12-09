# Character LCD, ultrasonic sensor, several boards, serial plotter and starter tutorials — tasks

Checkbox state is relative to `development` after the 1.3.0 merge (2026-12-07).

- [x] ADR 0012: timed peripherals on pin edges; several boards with their own clocks and serial links
- [x] Own HD44780-type controller model and 5 × 7 font
- [x] Peripheral layer: LCD on the falling edge of E, ultrasonic trigger and echo, pin mapping
- [x] Engine: several boards, event queue, serial links, analytic `pulseIn`, signal-only pins without re-solve
- [x] avr8js path: pin edges at the exact cycle, scheduled inputs
- [x] `LiquidCrystal` in the interpreter
- [x] Parts in the catalogue with variants (LCD 16 × 2 / 20 × 4, backlight blue / green); i18n ES/EN
- [x] 2D drawings and 3D models
- [x] Serial plotter tab; per-board serial monitor
- [x] Inspector fields (size, backlight, reference, distance slider, temperature)
- [x] Four examples
- [x] Five starter tutorials with goal checks
- [x] ADR 0013: ATtiny85 evaluation (spike test; part deferred to P-302)
- [x] Unit and e2e tests; light/night/English/3D screenshots; performance measured
- [x] Docs: acceptance rows, COMPLIANCE register, CHANGELOG, STATUS, ROADMAP, README (EN/ES)
