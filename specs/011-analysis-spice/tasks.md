# Analysis and exchange — tasks

Checkbox state is relative to `feature/v1.8.0-analysis-spice` (1.8.0, 2026-12-07).

- [x] Spec, plan and ADR 0018 (small-signal AC on the own solver, flattening for hierarchy, SPICE as a generic exchange subset, no noise or THD, no new dependencies)
- [x] Subcircuits: `port` and `subckt` parts, optional `subckts` in the document (validated on load), «Crear subcircuito», nesting to depth 4, recursion detection, flattening for simulation, analyses, SPICE, BOM and PCB
- [x] Hierarchical sheets: «Abrir hoja», breadcrumb bar, own undo history, one undo step on leaving, renamed ports follow in every copy
- [x] Block library in this browser (localStorage) with the blocks each one uses
- [x] Analyses: DC sweep, small-signal AC (Bode, −3 dB corner) and parameter sweep on the own solver
- [x] «Análisis» dialog with SVG plots in theme colours, CSV and SVG export
- [x] SPICE netlist export (generic models, generator with AC 1 and 50 Ω, markers for meters, EV-1 outputs only) and import (R, C, L, V, D, Q, M, 0 V sources; skipped lines reported with their number; one undo step)
- [x] Configurable bill of materials (reference designators, value, package, quantity, type, grouping, instruments, columns, CSV, saved options, parts inside blocks counted)
- [x] 2D drawings, schematic symbols, procedural 3D models and ES/EN names for the `port` and `subckt` parts
- [x] Three examples (Bode RC low-pass, DC sweep of an LED, two RC stages as subcircuits)
- [x] Unit tests (`tests/unit/analysis18.test.ts`, 22 tests) and e2e (`e2e/analysis18.spec.ts`, 4 tests), screenshots n01–n11, run times measured (Bode ≈ 41 ms, 26-point DC sweep ≈ 43 ms)
- [x] v1.7.0 e2e test for I2C, SPI and the encoder split into four tests
- [x] Docs: acceptance rows F2-US-39 … F2-US-43, COMPLIANCE register, ARCHITECTURE, CHANGELOG, STATUS, ROADMAP, README (EN/ES), llms.txt, specs index
- [ ] Left out: noise analysis, distortion / THD, SPICE import of `.subckt`, PMOS, controlled sources and K, SPICE export of the EV-1 program and digital chips, PCB placement of a whole block, editing a library block in place (see the spec)
