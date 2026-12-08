# Feature specs

Living, spec-anchored documents in the [GitHub Spec Kit](https://github.github.io/spec-kit/) layout. Each folder is one capability:

| Folder | Feature | Code | Detailed criteria |
|---|---|---|---|
| [001-3d-editor](001-3d-editor/spec.md) | 3D modeling editor | `src/core/`, `src/ui/` | [docs/ACCEPTANCE.md](../docs/ACCEPTANCE.md) (152 criteria) |
| [002-circuits](002-circuits/spec.md) | Circuits, EV-1, simulation | `src/circuits/` | [docs/ACCEPTANCE-PHASE2.md](../docs/ACCEPTANCE-PHASE2.md) (104 criteria) |
| [003-design-system](003-design-system/spec.md) | Taller de cobre visual system | `src/theme/`, `src/styles/`, `public/brand/` | [docs/ACCEPTANCE-DESIGN-V2.md](../docs/ACCEPTANCE-DESIGN-V2.md) |
| [004-transient-analysis](004-transient-analysis/spec.md) | Time-domain simulation, analog parts, oscilloscope (1.1.0) | `src/circuits/sim/`, `src/circuit3d/models/analog.ts` | [docs/ACCEPTANCE-PHASE2.md](../docs/ACCEPTANCE-PHASE2.md) (F2-US-13, F2-US-26) |
| [005-schematic-and-ics](005-schematic-and-ics/spec.md) | Schematic view, logic chips, 555, op-amp, 595, seven-segment display, relay (1.2.0) | `src/circuits/sim/devices.ts`, `src/circuits/ui/schematic.ts`, `src/circuit3d/models/ics.ts` | [docs/ACCEPTANCE-PHASE2.md](../docs/ACCEPTANCE-PHASE2.md) (F2-US-20.3, F2-US-28) |
| [006-lcd-boards-plotter](006-lcd-boards-plotter/spec.md) | Character LCD, ultrasonic sensor, several boards, serial plotter, starter tutorials (1.3.0) | `src/circuits/sim/hd44780.ts`, `src/circuits/sim/peripherals.ts`, `src/circuits/sim/engine.ts`, `src/circuits/ui/plotter.ts`, `src/circuits/tutorials.ts` | [docs/ACCEPTANCE-PHASE2.md](../docs/ACCEPTANCE-PHASE2.md) (F2-US-14.5, F2-US-16.6, F2-US-29 … 31) |
| [007-3d-shapes](007-3d-shapes/spec.md) | Every 3D shape back in the catalogue, five 3D examples (1.4.0) | `src/ui/catalog-state.ts`, `src/core/examples3d.ts`, `src/ui/catalog.ts` | [docs/ACCEPTANCE.md](../docs/ACCEPTANCE.md) (F1-US-01.3, F1-US-01.5, F1-US-29) |
| [008-pcb-editor](008-pcb-editor/spec.md) | Basic PCB editor: footprints, placement, two-layer tracks, DRC, Gerber and Excellon (1.5.0) | `src/circuits/pcb/` | [docs/ACCEPTANCE-PHASE2.md](../docs/ACCEPTANCE-PHASE2.md) (F2-US-32) |
| [009-more-components](009-more-components/spec.md) | More components: sensors, controls, semiconductors, 74HC logic, addressable LEDs, motors, bench supply, solar cell, fruit battery (1.6.0) | `src/circuits/catalog.ts`, `src/circuits/variants.ts`, `src/circuits/sim/devices.ts`, `src/circuits/sim/peripherals.ts`, `src/circuit3d/models/parts16.ts` | [docs/ACCEPTANCE-PHASE2.md](../docs/ACCEPTANCE-PHASE2.md) (F2-US-33) |
| [010-debug-instruments](010-debug-instruments/spec.md) | Debugging and instruments: interrupts, I2C and SPI, line debugger, logic analyser, pattern generator, frequency counter, I2C and SPI analysers, voltmeter, ammeter, I2C expander, I2C LCD, encoder motor (1.7.0) | `src/circuits/mcu/interp.ts`, `src/circuits/sim/engine.ts`, `src/circuits/sim/instruments.ts`, `src/circuits/ui/code-panel.ts`, `src/circuit3d/models/parts17.ts` | [docs/ACCEPTANCE-PHASE2.md](../docs/ACCEPTANCE-PHASE2.md) (F2-US-34 … F2-US-38) |
| [011-analysis-spice](011-analysis-spice/spec.md) | Analysis and exchange: DC sweep, frequency response (Bode), parameter sweep, SPICE netlist export and import, subcircuits and hierarchical sheets, configurable bill of materials (1.8.0) | `src/circuits/sim/analysis.ts`, `src/circuits/ui/analysis-panel.ts`, `src/circuits/spice.ts`, `src/circuits/subckt.ts`, `src/circuits/bom.ts` | [docs/ACCEPTANCE-PHASE2.md](../docs/ACCEPTANCE-PHASE2.md) (F2-US-39 … F2-US-43) |
| [012-3d-editor-tools](012-3d-editor-tools/spec.md) | 3D editor tools: drawing (freehand, lines, curves; extrude and revolve), four more shapes, place on faces, measure, quick group editing, local version history, SVG for laser cutting, 3MF export, block and brick views, 3D code blocks (1.9.0) | `src/core/sketch.ts`, `src/core/tools3d.ts`, `src/core/versions.ts`, `src/core/laser.ts`, `src/core/voxel.ts`, `src/core/threemf.ts`, `src/core/blocks3d.ts`, `src/ui/editor19.ts` | [docs/ACCEPTANCE.md](../docs/ACCEPTANCE.md) (F1-US-50 … F1-US-58) |

In each folder: `spec.md` (what and why), `plan.md` (how), `tasks.md` (progress). Task checkboxes reflect the last reviewed **committed** state, which is documented at the top of each `tasks.md`. The detailed evidence tables in `docs/` remain authoritative for individual criterion status.

`.specify/feature.json` names the feature currently in focus. Changing a Git branch does not change it.

New work: follow [docs/METHODOLOGY.md](../docs/METHODOLOGY.md). Do not invent a parallel layout.
