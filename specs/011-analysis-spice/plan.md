# Analysis and exchange: DC sweep, frequency response, SPICE netlists, subcircuits and bill of materials — plan

Decision record: [ADR 0018](../../docs/decisions/0018-analyses-spice-subcircuits.md).

## Modules

| Module | Role |
|---|---|
| `src/circuits/sim/analysis.ts` | Probes (voltmeter, ammeter, multimeter in V or A mode), sweep targets and values, `dcSweep`, `acSweep` (small-signal on `AnalogSolver.smallSignal()`, complex system solved as a real 2n system, generator as the AC source), `cornerFrequency` (−3 dB), `decades`, `analysisCsv`. Works on the flattened document and never modifies it. |
| `src/circuits/sim/analog.ts`, `circuit.ts` | `AnalogSolver.smallSignal()` returns the linearised conductances of the last Newton iteration; the analyses build the circuit with `buildCircuit`, so board pins are high-impedance inputs and logic chips keep their initial state. |
| `src/circuits/ui/analysis-panel.ts` | The «Análisis» dialog: analysis choice, target and range fields, run, SVG plots with theme colours, corner readout, save as CSV and SVG. |
| `src/circuits/spice.ts` | `exportSpice` (flattened circuit to a `.cir` text and the list of what was not exported) and `importSpice` (parser for R, C, L, V, D, Q, M, 0 V sources and the export's markers; continuation lines, scale suffixes via `spiceNumber`, line-numbered reports; grid layout with one wire lane per node). |
| `src/circuits/subckt.ts` | `SubcktDef`, `portsOf`, `makeSubckt`, `sheetDoc` / `mergeSheet`, `syncInstances`, `flattenDoc` (ids `instance/part`, depth `MAX_DEPTH` = 4), `isRecursive`, `outerId`, and validation of definitions. |
| `src/circuits/bom.ts` | `buildBom` (reference designators, value, package, quantity, type, grouping, instruments), `bomCsv`, `BOM_DEFAULT`, `loadBomOptions` / `saveBomOptions` (localStorage `elecvocad:bom`). |
| `src/circuits/store.ts` | Sheet stack: entering a sheet pushes its own history; leaving writes it back as one undo step on the main circuit. |
| `src/circuits/model.ts`, `catalog.ts`, `i18n.ts` | Optional `subckts` in `CircuitDoc` (validated on load), the `port` and `subckt` parts (pins from the definition's ports), ES/EN texts. |
| `src/circuits/ui/workspace.ts`, `circuits.css` | Toolbar button, Export menu entries (SPICE netlist, import, bill of materials), «Crear subcircuito», «Abrir hoja», breadcrumb bar, block library dialog (localStorage `elecvocad:subckt-library`), bill of materials dialog. |
| `src/circuits/ui/draw.ts`, `schematic.ts`, `src/circuit3d/models/` | 2D drawings, schematic symbols and own procedural 3D models of the `port` and `subckt` parts. |
| `src/circuits/pcb/footprints.ts`, `board.ts` | The PCB is built from the flattened document: inner parts get their own footprints; port and block have none. |
| `src/circuits/examples.ts` | Three examples: `bode`, `ivsweep`, `subckt`. |

## Tests

- `tests/unit/analysis18.test.ts` (22 tests) — F2-US-39.1–39.7 (Bode of the RC filter, series RLC, op-amp gain, DC sweep of the LED, parameter sweep, error cases, CSV), F2-US-40.1–40.4 (export, round trip, hand-written import, SPICE numbers), F2-US-41.1–41.6 (two copies equal the flat circuit, make a block, nesting and recursion, sheets and undo, save and open, footprints), F2-US-42.1–42.3 (bill of materials, CSV columns, saved options), F2-US-43.1–43.2 (parts and examples).
- `e2e/analysis18.spec.ts` (4 tests) — F2-US-39 (the three analyses in the UI, CSV and SVG, light, night and English, timing), F2-US-40 (SPICE export download and import with its skipped-line list, one undo step), F2-US-41 (block from a selection, enter and leave a sheet, every copy follows, simulation, schematic, 3D, PCB, save and reopen, library), F2-US-42 (configurable bill of materials); screenshots n01–n11.
- The v1.7.0 e2e test for I2C, SPI and the encoder was split into four tests so that no test exceeds the 60 s budget on the CI runner.
