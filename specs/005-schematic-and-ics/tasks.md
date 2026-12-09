# Schematic view, logic and integrated circuits — tasks

Checkbox state is relative to `development` after the 1.2.0 merge (2026-12-07).

- [x] ADR 0011: mixed-signal devices with settling steps
- [x] Op-amp element in the analog solver; static matrix rebuilt on a step change (regression test)
- [x] Devices: logic gate chips, 555, 595 shift register, relay; state kept across rebuilds
- [x] Settling loop in the time-domain path (after steps and after pin changes)
- [x] `shiftOut` / `shiftIn` in the interpreter
- [x] Parts in the catalogue with DIP pinouts, seven-segment display, relay; i18n ES/EN; palette group
- [x] Variants: display common cathode / anode and colour, relay coil 5 V / 12 V
- [x] 2D drawings and 3D models
- [x] Schematic view with SVG export
- [x] Inspector fields
- [x] Six examples
- [x] Unit and e2e tests; light/night/English/3D screenshots; performance measured
- [x] Docs: acceptance rows, COMPLIANCE register, CHANGELOG, STATUS, ROADMAP, README (EN/ES)
- [x] 1.11.1: routed schematic wires (around symbols and pins, no overlaps between nets), glyphs outward, board pins only when used; geometric unit tests over all examples and tutorials
