# Basic PCB editor — tasks

Checkbox state is relative to `development` after the 1.5.0 merge (2026-12-07).

- [x] Spec and ADR 0015 (PCB section in the circuit document, own Gerber/Excellon writers, parser only in tests)
- [x] Footprints for every on-board part, following the variants (resistor power, transistor pinout and package, capacitor can, DIP)
- [x] Board model: J1 header for EV-1 nets, automatic placement, connectivity, ratsnest, DRC
- [x] Gerber, Excellon and ZIP export, validated with an independent parser in unit and e2e tests
- [x] PCB view: drag, rotate, tracks on two layers, width, delete, board size, DRC list, export; undo and autosave
- [x] Example "PCB: LED and battery" (DRC clean)
- [x] ES/EN texts, light and night colours, screenshots, redraw time measured
- [x] Docs: acceptance rows F2-US-32, COMPLIANCE register, CHANGELOG, STATUS, ROADMAP, README (EN/ES), llms.txt
- [ ] Vias, copper pours, autorouter, SMD, bottom-side parts and the 3D board view (P-410)
