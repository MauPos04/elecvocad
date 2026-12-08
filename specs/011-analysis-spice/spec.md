# Analysis and exchange: DC sweep, frequency response, SPICE netlists, subcircuits and bill of materials — specification

**Feature:** 011-analysis-spice  
**Release:** 1.8.0 (ROADMAP P-408)  
**Detailed criteria:** [docs/ACCEPTANCE-PHASE2.md](../../docs/ACCEPTANCE-PHASE2.md) rows F2-US-39.x … F2-US-43.x.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decision:** [ADR 0018](../../docs/decisions/0018-analyses-spice-subcircuits.md).

## Why

Once a circuit works, a learner asks "what happens if I change this value?" and "how does it respond at other frequencies?". The simulator ran one operating point or one time-domain run at a time; the answers needed many manual runs. A second need is to move work in and out: a netlist from a textbook or another tool, a circuit that is too big to read on one sheet, a parts list to buy from. This release adds sweeps and a frequency response with plots, a SPICE netlist in and out, blocks that can be reused and opened as sheets, and a bill of materials that can be configured. Each has to stay honest about what it is: the same simulator, not a SPICE engine.

## In scope

### Analyses («Análisis» dialog, toolbar button)

Three analyses of the current circuit. They read the voltmeters, ammeters and multimeters (V or A mode) in it; without any, the dialog says so. Results are SVG plots drawn with theme colours (light and night).

- **DC sweep.** Steps a source (bench supply voltage, generator offset) or a component value (resistor, potentiometer, capacitor, inductor, photoresistor, transistor beta, MOSFET threshold), from a start to an end value in a linear or a logarithmic scale (up to 1001 points), re-solves the operating point at each value and plots every meter (V or A). Generators are held at their offset.
- **Frequency response (Bode).** Small-signal AC analysis. Every device is linearised at the operating point (the Newton companion conductances of the last iteration, `AnalogSolver.smallSignal()`), capacitors add jωC and inductors 1/(jωL), and the complex system is solved as a real system of twice the size. The signal generator is the AC source. The plot shows gain in dB and phase in degrees relative to the generator terminal voltage, per meter, with frequency on a logarithmic axis (1 mHz to 10 MHz, up to 100 points per decade). The −3 dB corner frequency is reported. It needs a generator and at least one meter.
- **Parameter sweep.** A family of up to eight curves: Bode curves for different values of a component when the circuit has a generator, DC sweeps when it has not.
- **Export.** Save as CSV (one column per meter; dB and degrees for Bode) and as a standalone SVG file.
- Board pins are high-impedance inputs and logic chips keep their state during an analysis. The circuit document is not changed by an analysis.

### SPICE netlist (Export menu)

- **Export** (`.cir`) of the flattened circuit: R, C, L, V, D, Q, M and X lines, ground as node 0, generic `.model` lines from the simulator's own parameters (never a manufacturer model). The signal generator is a V source with `SIN` or `PULSE`, `AC 1` and its 50 Ω output resistor `R…_OUT`; the op-amp is an `EV_OPAMP` subcircuit (a controlled source plus an output resistor); the ammeter is a 0 V source marked `; ammeter`; the voltmeter is a 10 MΩ resistor marked `; voltmeter`. Of the EV-1 only its 5 V and 3.3 V outputs are exported; the program and the digital chips have no SPICE equivalent and are listed as not exported.
- **Import** («Importar netlist SPICE…»): R, C, L, V (DC, SIN, PULSE), D (`BV` gives a zener, `DLED_<COLOR>` an LED), Q (NPN and PNP with `BF`), M (N-channel), 0 V sources (they become ammeters) and the markers of the program's own export. Continuation lines and scale suffixes are understood; the first line is the title. `.subckt` blocks, P-channel MOSFETs, K and any other card are listed with their line number and skipped. Parts are laid out on a grid with one wire lane per node. The import is one undo step.

### Subcircuits and hierarchical sheets

- Two new parts: `port` (a sheet port with a name) and `subckt` (an instance of a block). The instance's pins come from the definition's ports, sorted top to bottom and then left to right, with duplicate names suffixed.
- `CircuitDoc` gains an optional `subckts: SubcktDef[]`. Projects saved with 1.7.0 or earlier open unchanged; a bad definition is refused on load.
- **«Crear subcircuito»** from a multi-selection that contains ports: wires between selected parts go inside; outside wires that ended on a port move to the instance pin; other wires that cross the boundary are removed.
- **«Abrir hoja»** enters the definition's sheet with its own undo history and a breadcrumb bar (Volver / Circuito principal › name). Leaving writes the sheet back as one undo step on the main circuit; every copy updates; renaming a port renames that terminal on every copy. The simulation must be stopped to enter a sheet.
- Nesting up to depth 4 (`MAX_DEPTH`); recursion is detected.
- **Flattening** (`flattenDoc`) gives the simulation, the analyses, SPICE, the bill of materials and the PCB one plain circuit. Inner parts get the ids `instance/part`; alerts are shown on the instance. Parts inside blocks get their own footprints on the board; the port and the block itself have none.
- **Block library** stored in this browser (localStorage, key `elecvocad:subckt-library`), with the blocks each one uses. A block can be inserted into any project; inside a sheet it cannot contain the sheet itself.
- Both parts have Spanish and English names, a 2D drawing, a schematic symbol and an own 3D model.

### Bill of materials (Export → «Lista de componentes»)

Reference designators (footprint prefixes; off-board parts A, BB, TP, X), value, package (footprint name), quantity and component type; group by value or one row per part; include instruments (optional); choose the columns. The CSV has the chosen columns; the default keeps the 1.0 header `Nombre,Cantidad,Componente,Valor`. The options are saved in localStorage (`elecvocad:bom`). Parts inside subcircuits are counted.

### Examples (three)

«Bode: filtro RC paso bajo» (1 kΩ and 100 nF; corner 1/(2πRC) ≈ 1.59 kHz, 1588 Hz measured in the app at 40 points per decade); «Barrido DC: curva del LED» (bench supply 0–5 V, 220 Ω, red LED, ammeter, voltmeter; about 13.5 mA at 5 V); «Subcircuitos: dos etapas RC» (an RC block used twice; corner about 595 Hz = 0.374 / (2πRC)).

## Acceptance

- **F2-US-39** (analyses). WHEN a circuit has meters THE SYSTEM SHALL sweep a source or a component value and plot every meter; the Bode of the RC low-pass SHALL have its corner at 1/(2πRC) within 1 %, −45° there and −20 dB per decade above it; the series RLC SHALL peak at 1/(2π√LC); the non-inverting op-amp SHALL read 6 dB with no phase shift; a circuit without a meter or without a generator SHALL say so and no analysis SHALL change the circuit; results SHALL save as CSV and SVG.
- **F2-US-40** (SPICE). THE SYSTEM SHALL export ground as node 0 with generic models only, the generator with `AC 1` and its 50 Ω, and the meters marked; an exported circuit SHALL import back with the same parts and the same Bode corner; a hand-written netlist SHALL import with suffixes, continuation lines and models, and unsupported lines SHALL be listed with their number.
- **F2-US-41** (subcircuits and sheets). Two copies of a block SHALL simulate as the flat circuit; a selection with ports SHALL become a block with its wires kept; blocks SHALL nest and recursion SHALL be detected; editing a sheet SHALL be one undo step on the main circuit and a renamed port SHALL rename the terminal of every copy; subcircuits SHALL survive save and open and a 1.7.0 project SHALL open unchanged; parts inside blocks SHALL get footprints and the port and the block none.
- **F2-US-42** (bill of materials). THE SYSTEM SHALL group by value with references and packages, count parts inside blocks, include instruments only on request, write the CSV with the chosen columns (English headers in English), keep the 1.0 header by default, and fall back to the defaults when the saved options are damaged.
- **F2-US-43** (parts and examples). The `port` and `subckt` parts SHALL have ES/EN names, catalogue entries, 3D models and pins from the port list; the three examples SHALL run without alerts.

## Not done (left out on purpose)

- **Noise analysis.** It needs device noise models that the simplified models of the simulator do not have; the numbers would mislead.
- **Distortion / THD.** The AC analysis is linear small-signal. Harmonic analysis would need a long periodic-steady-state transient plus an FFT, which is not viable with the piecewise-linear diodes of the educational models.
- SPICE import of `.subckt` definitions, P-channel MOSFETs, controlled sources (E, F, G, H), coupled inductors (K) and transient or AC command cards (they are reported and skipped).
- SPICE export of the EV-1 program and of the digital chips (no SPICE equivalent; listed as comments).
- PCB placement of a whole block as one footprint (the parts inside are placed individually).
- Editing a library block in place (insert it, edit it in the project, save it again).

## Simplifications

- The analyses are not SPICE: they use the simulator's own models and nodal solver, so a result is as good as those models (see ADR 0010 and ADR 0018). The AC analysis is small-signal around the operating point and does not show large-signal effects such as clipping.
- A SPICE netlist is an exchange subset with generic models. A manufacturer's `.model` is never written, and on import only the keys the simulator knows are used (`BV` for a zener, `BF` for a transistor, the colour in the LED model name).
- Flattening is done on the fly for analysis, export and the PCB; in the document the blocks stay blocks.
