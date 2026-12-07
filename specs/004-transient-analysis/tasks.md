# Time-domain simulation — tasks

Checkbox state is relative to `development` after the 1.1.0 merge (2026-12-07).

- [x] ADR 0010: transient method, models, routing rule
- [x] `AnalogSolver` with BDF2 companion models, Newton + limiting, LU cache
- [x] Reference tests: RC, RL, RLC, RC filter with AC, NPN switch/active, PNP, N-MOSFET, DC equivalence
- [x] `TransientCircuit`: pin waveforms, step choice, frame budget, averaging, peak filtering, state across rebuilds
- [x] Engine routing (`needsAnalog`) without changing 1.0 circuits
- [x] Parts: capacitor, inductor, NPN, PNP, N-MOSFET, signal generator, oscilloscope (catalogue, model, i18n ES/EN)
- [x] 2D drawings and oscilloscope screen with readouts
- [x] Inspector fields with SI prefixes; live generator and time base
- [x] 3D models for the new parts
- [x] Four examples (RC charge, transistor switch, RC filter, RLC)
- [x] Unit and e2e tests; light/night/English/3D screenshots
- [x] Part variants (F2-US-27): resistor power rating, capacitor voltage rating, transistor package and pin order; alerts; 2D/3D sizes; inspector; tests
- [x] Docs: acceptance rows, COMPLIANCE register, CHANGELOG, STATUS, ROADMAP, README (EN/ES)
