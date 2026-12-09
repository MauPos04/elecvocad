# Changelog

Format based on Keep a Changelog. SemVer. Changes before 1.0.1 are in the git history.

## [1.11.1] - 2026-12-09
### Changed
- **Schematic wiring**: the wires are routed on a 0.05 in grid around the symbols, the pins and the power glyphs (A* over grid point and heading, with a cost for bends and crossings; nets drawn shortest first, each as one connected tree). Lines of different nets cross only at right angles, never run on top of each other and never end on another net's wire. Ground and supply glyphs point away from their symbol; symbols are placed without overlapping; the EV-1 shows only the pins that another part uses, on the side of the parts they go to. `tests/unit/schematic1111.test.ts` checks the geometry of every example and tutorial (orthogonal segments, no segment through a symbol, a glyph or another net's pin, every net connected, nothing left unrouted, under 5 s for all examples).
- **Breadboard drawings with volume and real-part detail** (own procedural designs; no artwork from other simulators): shared light-and-shade gradients from two new theme tokens (`shine`, `shade`) over every part body, letting the pointer through; electrolytic can with a row of minus signs on the stripe, crimp groove, rubber seal, aluminium top and printed rating; ceramic disc with its EIA code (104 = 100 nF) and the coating run down onto kinked legs; carbon-film resistor profile with the bands following it; 5 mm LED with the base flange flat on the cathode side and the lead frame seen through the epoxy; glass zener; TO-92 and TO-220 details; tactile switch plate; knurled potentiometer knob; coin cell and 9 V jacket; DIP legs with shoulders.
- **3D capacitors**: electrolytic with rubber seal, crimp groove, sleeve rolled over the edge, curved stripe with minus signs and a vent cross on the top; ceramic as a domed disc with the coating over kinked legs.
- **README screenshots** (English and Spanish, each in its own language): oscilloscope, 3D circuit view, PCB 2D and 3D, 3D editor; captured by `scripts/capture-readme.mjs`.

### Fixed
- A ceramic capacitor of 1 µF or more (kind «cerámico») was drawn as an electrolytic can in 3D and given a can-sized body; it is now a disc everywhere.
- The export button of the PCB panel no longer clips its English label.

## [1.11.0] - 2026-12-07
### Added
- **Physics lab** in the 3D editor (button «Física» in the toolbar): a panel to set gravity (m/s², 0–50), duration (0.5–20 s) and a floor with its material, then press «Simular». The engine is Rapier (`@dimforge/rapier3d-compat` 0.21, Apache-2.0), loaded on the first run as a separate chunk (ADR 0021). The world is in millimetres, grams and seconds, computed at 120 Hz and recorded at 60 frames per second, up to 80 bodies.
- **Bodies**: each shape is moving, fixed or out of the simulation (holes and hidden shapes are always out); five generic materials (wood, plastic, metal, rubber, ice) with density, friction and restitution; the mass is shown from the shape's volume; optional initial velocity; optional path. Moving shapes collide as convex hulls (one per visible solid piece of a group), fixed shapes as their exact triangles; continuous collision detection on moving bodies.
- **Joints**: hinge (axis X, Y or Z, optional motor with rpm and maximum torque in N·m), fixed joint and spring (stiffness N/m, damping N·s/m, rest length), between two selected shapes or between one shape and the world; the joint points are editable and drawn in the view.
- **Timeline**: play, pause and a slider over the recorded run; the view moves the shapes without changing the design, so undo, autosave and export are untouched. «Aplicar este instante» writes the current frame into the design as one undo step (the design scale is kept); «Volver al diseño» returns to the design. Paths of the traced bodies are drawn in the view.
- **Data**: «Datos (.csv)» exports time, body, position, velocity and speed for every frame and moving body.
- Example **«Laboratorio de física»**: a ramp with three balls (rubber, metal, wood), a pendulum on a hinge, a turntable driven by a motor with a block on it and a weight on a spring (11 shapes, 7 moving bodies, 3 joints, 6 paths).
- The physics setup is saved with the project as an optional `physics` section (validated on open; deleted shapes are pruned on save). Old projects open unchanged.
- Evaluated and **not delivered**: a micro:bit-type board (the only emulator of its chips, QEMU, is GPL-2.0; the MIT MakeCode simulator runs MakeCode programs, not firmware) and a Wi-Fi board (Espressif's QEMU fork is GPL-2.0; the `esp32-emu` package bundles the proprietary boot ROM, needs cross-origin isolation and a WebSocket gateway). ADR 0022, ROADMAP P-309 and P-310.
- Tests: `tests/unit/physics111.test.ts` (25 tests, F1-US-59 … F1-US-65: free fall, restitution, pendulum and spring periods, motor torque limit, joints, validation, recording, CSV, save and reload) and `e2e/physics111.spec.ts` (4 tests).
- New runtime dependency: `@dimforge/rapier3d-compat` 0.21.0 (Apache-2.0, no dependencies of its own).

### Fixed
- Project sections read before their workspace registers (the autosave is restored before the workspaces are built) are now delivered when the workspace registers. This also fixes the loss of the 1.9.0 `blocks3d` section (3D code blocks) on reload.

### Changed
- The production CSP is unchanged: the engine needs only `'wasm-unsafe-eval'`, already allowed for the CSG engine.
- Measured: engine load 67 ms in Node; the example (5 s) 93 ms in Node, about 0.2 s in the browser (dev and production builds); 20 s of the example 173 ms. The engine chunk is about 4.3 MB (1.7 MB gzip) and is downloaded only on the first run.

### Known simplifications
- Concave moving shapes (a torus, a cup) collide as their convex hull; fixed shapes are exact.
- No soft bodies, rolling resistance, joint limits, slider joints, gears or belts; the motor is a velocity motor with a torque limit (no electrical model, no link to the circuit simulation yet).
- Joint points are world points at the start: moving a shape after adding a joint needs its point edited.
- The recording becomes stale when the design changes and must be run again; there is no live interactive mode.
- Material values are typical generic values, not from a supplier.

## [1.10.0] - 2026-12-07
### Added
- **Vias** (tool «Vía», V; or L while routing, which ends the track with a via and continues on the other layer): a plated hole that joins the two copper layers (default pad 0.9 mm, drill 0.45 mm). Connectivity, DRC (a loose via is reported, a via touching another net is a short), Gerber (both coppers, tented, no mask opening) and the PTH drill file include them. ADR 0020.
- **Copper pours** (tool «Plano»): a rectangle drawn with two clicks on a layer, assigned to a net with a select (the net is anchored to a part and pin so it keeps its name when the circuit changes). The pour keeps a clearance from other nets (default the larger of the rule clearance and 0.4 mm), is clipped to the board minus the edge clearance, joins the pads of its net that it touches and is written as a region plus clear-polarity knock-outs. Connectivity reads the pour through a raster of at least 0.1 mm cells; pieces cut off from the net are reported in the DRC as islands.
- **Keep-out areas** (tool «Zona prohibida»): a rectangle that forbids tracks, vias and pours on both layers (the document can store a narrower choice per area; the interface does not offer it yet). The DRC reports what enters it and the autorouter goes around it.
- **Teardrops** (checkbox «Gotas en pads y vías»): small copper regions that join a track to a round pad or a via. They are generated from the board, not stored, stay DRC clean and go to the copper Gerber as regions.
- **Mounting holes** (checkbox «Agujeros de montaje M3 en las esquinas»): four M3 holes (3.2 mm drill), 4 mm in from each corner, only when the board is at least 14 mm on each side. They are non-plated and go to their own drill file; copper must keep clear of them.
- **SMD packages and a part property «Montaje en la PCB»**: resistor and LED tht, 0805 or 1206; non-polarised capacitor tht, 0805 or 1206 (the electrolytic stays radial); diode and zener tht or SOD-123; DIP chips dip, dip600 (wide, rows 15.24 mm) or SOIC-8 (1.27 mm pitch, rows 5.4 mm). The property only changes the footprint: the electrical model does not change. The transistor package list gains **TO-126** (leads 2.29 mm; BJT 1.5 A and 1.25 W, MOSFET 2 A and 1.25 W) and **SOT-23** (pins 1 base or gate, 2 emitter or source, 3 collector or drain; BJT 0.5 A and 0.25 W, MOSFET 0.3 A and 0.35 W) with generic limits. Footprints are drawn from generic nominal measurements; no footprint library is copied. This also delivers the TO-126 and wide DIP leftovers of 1.6.0 (P-406).
- **Bottom-side parts** (key B flips the selected footprint): the footprint is mirrored (x to −x before the rotation), its SMD pads go to the bottom copper and paste, and its silkscreen to the bottom legend. SMD pads exist only on their side; overlap is checked between parts on the same side when one is SMD.
- **Autorouter** (button «Autorrutear lo pendiente»): own grid A* router written from scratch (0.635 mm grid, 8 directions, bend penalty, via cost 10 cells by default, one or two layers). Obstacles: copper of other nets plus clearance and half the track width, the board edge, mounting holes and keep-outs. It routes the ratsnest shortest connection first and is one undo step. No code from any other router or editor.
- **3D board view** (2D / 3D switch in the PCB panel, loaded on demand): the substrate extruded with every hole, top and bottom textures painted from mask, copper and silkscreen, a generic body per footprint (boxes, cylinders, axial bodies and domes sized from the footprint: chips, SMD parts, transistors, capacitor cans, LEDs, headers) and bottom parts below the board, with an orbit camera. Generic bodies, not manufacturer models. New colour tokens `PCB3D_COLORS` in `src/theme/tokens.ts`.
- **Enclosure from the outline** («Caja para la placa (.stl)»): a box from the board outline (wall 2 mm, clearance 1 mm), posts under the mounting holes with 2.5 mm pilot holes, the board lifted above the bottom parts, 2 mm of headroom over the tallest part, a slot for the J1 header on the nearest wall and an optional lid with a lip. It reuses the conventions of the EV-1 case box.
- **Fabrication files**: pick-and-place CSV («Posiciones para montaje (.csv)»: Designator, Value, Package, Mid X (mm), Mid Y (mm), Rotation, Layer, Mount) and IPC-D-356 netlist («Netlist IPC-D-356 (.ipc)»: 80-column records 317 and 327, metric `UNITS CUST 1`, vias as test points, ending with 999). The Gerber ZIP gains paste layers (only when a side has SMD pads), a bottom silkscreen (only when a part is on the bottom), the regions of pours and teardrops, the PTH drill file with the vias and an NPTH drill file for the mounting holes. All written by own code from the published format descriptions.
- Example **«PCB avanzada: 555 en SMD»** (id `pcbsmd`): a 555 blinker with 0805 resistors, ceramic capacitor and LED and a SOIC-8 555, the LED resistor R3 on the bottom side, a 46 × 32 mm board, mounting holes, a ground pour on the bottom copper, a keep-out area and teardrops; the autorouter lays the tracks when the example opens (20 tracks and 5 vias, DRC clean).
- Old boards open unchanged: every new `PcbDoc` field is optional (`vias`, `pours`, `keepouts`, `teardrops`, `mountHoles`, and `side` in a placement) and malformed values are rejected by the validation.
- Tests: `tests/unit/pcb110.test.ts` (27 tests, F2-US-44 … F2-US-51 and F2-US-49.5) and `e2e/pcb110.spec.ts` (6 tests). No new dependencies.

### Changed
- The PCB toolbar has the tools Mover, Pista, Vía, Plano and Zona prohibida; Delete removes the selected track, via, pour or keep-out.
- The overlap check now compares only parts on the same side when one of them is SMD.
- Measured in Node (unit-test environment, 80 × 60 mm boards): autorouter LED 12 ms, 555 33 ms, 4017 sequencer 40 ms, seven-segment 53 ms, BCD 54 ms, 595 shift register 72 ms (one connection left); the advanced example (build with autorouting) 47 ms; the 3D board build 55 ms.

### Known simplifications
- The autorouter has no rip-up and retry and no push-and-shove: a dense board can leave connections in the ratsnest (the 595 example leaves one on 80 × 60 mm); what it routes never breaks the rules.
- Pours have no thermal reliefs; islands are reported in the DRC, not removed. Pours and keep-outs are rectangles drawn with two clicks (no polygon editing).
- The board outline stays rectangular (no arbitrary outline or cut-outs).
- The circuit 3D view (breadboard) still shows TO-92 bodies for TO-126 and SOT-23 transistors and does not model SMD parts; only the PCB 3D view has a body per package. Bodies are generic, not manufacturer models.
- Gerber, Excellon, pick-and-place and IPC-D-356 files have not been verified by a board house, an assembler or a test house; IPC-D-356 is checked only by our own fixed-column tests (no independent parser).
- STEP export was evaluated and is **not delivered**: no permissively licensed STEP kernel or verifier works in the browser (OpenCascade.js is LGPL-2.1, which the licence policy does not allow), and a hand-written AP214 writer could not be checked by an independent reader. The enclosure keeps exporting STL and the board is shown in the PCB 3D view (ADR 0020).

## [1.9.0] - 2026-12-07
### Added
- **Drawing** (Draw menu or the P key): freehand strokes, straight lines and a smooth curve (Catmull–Rom) on the active workplane. A drawing is a closed outline or an open line with a width, stored as a new primitive `sketch` (the points are kept in the drawing's millimetres, normalised to a unit box and sized by the scale). Inspector: operation extrude or revolve (revolve around the drawing's left edge, angle 10–360°, end caps for partial turns), a smooth checkbox and the line width. Freehand strokes are simplified (Ramer–Douglas–Peucker). Enter or double-click finishes, Esc cancels. ADR 0019.
- **Four more shapes**: capsule, hex nut (hole ratio), arrow and cross; the catalogue now has 20 basic shapes. A new 3D example «Mesa de taller» / Workbench uses the four new shapes and a vase drawing revolved around its edge. Gears already existed since 1.4.0.
- **Place on faces**: the command «Poner sobre una cara» / Put on a face (O) moves the selection onto a clicked face (base centre on the point, down into the face). A status-bar checkbox «Sobre caras» / On faces (remembered in the browser) makes new shapes land on the face under the cursor; it is off by default so the established placement does not change (ADR 0019).
- **Measure** (K): two clicks on faces (snapping to triangle corners within 10 px) or on the plane; the label shows the distance and ΔX ΔY ΔZ. Esc removes it.
- **Quick group editing** (double-click a group, E or the button): the parts become top-level in place and a bar shows «Editando el grupo "name" · Terminar» / Editing the group "name" · Done; shapes added meanwhile join the group when you finish; name, colour and type are restored.
- **Local version history** (Versions button): IndexedDB database `elecvocad-versions`; an automatic snapshot at most every 5 minutes while editing, a manual snapshot with an optional name, identical content is not stored twice, at most 30 per project (automatic ones are dropped first), snapshots over 8 MB are refused. Restoring is one undo step and the list survives a reload. Nothing leaves the browser.
- **SVG for laser cutting** (Export menu): the outline is the top silhouette or a slice at a height (manifold `slice`); parts are laid out in a row with a gap or kept in place; red hairline of 0.01 mm (cut), no fill, real millimetres.
- **Block and brick views** (view toolbar): solids drawn as voxels (automatic cell ≈ longest side / 24, at least 1 mm, in 0.5 mm steps, at most 96 cells per axis) or as bricks (runs of at most three cells, each layer turned 90°, staggered joints, rounded edges, no studs; own design, not the look of any toy or game brand). A view only: shapes stay selectable and editable.
- **3MF export** (Export menu): own ZIP writer (stored entries, CRC-32, fixed dates, so the bytes are reproducible) and a model XML written from the published 3MF core specification; one mesh object per part with its colour in `basematerials`, in millimetres.
- **3D code blocks** (P-303, «Bloques 3D» / 3D blocks dialog): Blockly (already a dependency, Apache-2.0, loaded on demand) with own blocks «add shape … at x y z, size, turn» and «note», plus the standard repeat and count-with loops, math (arithmetic, single-argument functions, trigonometry in degrees, round, modulo) and variables. The saved workspace JSON is interpreted directly (`src/core/blocks3d.ts`); no code is generated or evaluated. Limits: 500 shapes and 200 000 steps. The output becomes a group «Bloques» / Blocks that each run replaces (one undo step); the program is saved in the project file under `blocks3d` (older projects have none and still open).
- Old projects (1.8.0 and earlier) open unchanged; the new shapes and drawings round-trip through save and open. New colour tokens in `src/theme/tokens.ts` (`LASER_COLORS`, `BLOCK3D_COLORS`) and theme colours for the new shapes.
- Tests: `tests/unit/editor19.test.ts` (F1-US-50 … F1-US-58) and `e2e/editor19.spec.ts` (7 tests). No new dependencies.

### Changed
- The 3D catalogue grows from 16 to 20 shapes; the drawing primitive is created from the Draw menu, not from the catalogue.
- Measured in Node (unit-test environment, workbench example): block voxelisation plus bricks 5.3 ms, 3MF export 7.1 ms (150 KB), laser outline of six parts 12.6 ms, a slice 2.7 ms, the starter block program 0.022 ms per run.

### Known simplifications
- Quick group editing folds the group's own rotation into its parts (the shapes look the same on screen).
- Place on faces is off by default (ADR 0019); «Poner sobre una cara» works always.
- The block and brick views are only a view: they are not exported and do not change the shapes.
- Laser SVG: no kerf compensation, no engrave layer, no nesting or rotation optimisation.
- 3MF: no compression, textures, print settings or several build plates.
- 3D code blocks have no «if» or logic blocks and no text or drawing shapes.
- STEP export is still pending and goes with P-410.

## [1.8.0] - 2026-12-07
### Added
- «Análisis» dialog (toolbar button): three analyses of the current circuit, plotted from the voltmeters, ammeters and multimeters (V or A mode) in it. **DC sweep:** steps a source (bench supply voltage, generator offset) or a component value (resistor, potentiometer, capacitor, inductor, photoresistor, transistor beta, MOSFET threshold) and re-solves the operating point at each value; generators are held at their offset. **Frequency response (Bode):** small-signal AC analysis that linearises every device at the operating point (the Newton companion conductances of the nonlinear devices), adds jωC and 1/(jωL) and solves the complex system as a real system of twice the size, with the generator as the AC source; gain in dB and phase in degrees relative to the generator terminal voltage, and the −3 dB corner frequency is reported. **Parameter sweep:** a family of Bode curves when the circuit has a generator, or of DC sweeps when it has not. Plots are SVG drawn with theme colours (light and night); results save as CSV (one column per meter, dB and degrees for Bode) and as a standalone SVG. It is not SPICE: the same nodal solver as the simulation, so the same models and the same limits. Board pins are high-impedance inputs and logic chips keep their state during an analysis. ADR 0018.
- SPICE netlist **export** (`.cir`, Export menu) of the flattened circuit: R, C, L, V, D, Q, M and X lines, ground as node 0, generic `.model` lines made from the simulator's own parameters (never a manufacturer model). The signal generator is a V source with `SIN` or `PULSE`, `AC 1` and its 50 Ω output resistor `R…_OUT`; the op-amp is an `EV_OPAMP` subcircuit (controlled source plus output resistor); the ammeter is a 0 V source marked `; ammeter` and the voltmeter a 10 MΩ resistor marked `; voltmeter`; of the EV-1 only its 5 V and 3.3 V outputs are exported, and what is left out is listed as not exported.
- SPICE netlist **import** (Export menu → «Importar netlist SPICE…»): R, C, L, V (DC, SIN, PULSE), D (`BV` gives a zener, `DLED_<COLOR>` an LED), Q (NPN and PNP with `BF`), M (N-channel) and 0 V sources (become ammeters), plus the markers of the program's own export; continuation lines, scale suffixes (`k`, `meg`, `u`, `n`, `p`…) and the title-line rule. `.subckt` blocks, P-channel MOSFETs, K and every other card are listed with their line number and skipped. Parts are laid out on a grid with one wire lane per node; the whole import is one undo step.
- Subcircuits and hierarchical sheets. New parts `port` (a sheet port with a name) and `subckt` (an instance of a block; its pins come from the definition's ports, sorted top to bottom and then left to right, duplicates suffixed). The circuit document gains an optional `subckts` list (projects saved with 1.7.0 or earlier open unchanged; the list is validated on load). «Crear subcircuito» turns a multi-selection that contains ports into a block (wires between selected parts go inside; wires outside that ended on a port move to the instance pin; others that cross the boundary are removed). «Abrir hoja» enters the definition's sheet with its own undo history and a breadcrumb bar (Volver / Circuito principal › name); leaving writes it back as one undo step on the main circuit, every copy updates, and renaming a port renames that terminal on every copy. Nesting up to depth 4, recursion is detected. Both parts have a 2D drawing, a schematic symbol, an own 3D model and Spanish and English names.
- Flattening for simulation, analyses, SPICE, the bill of materials and the PCB: inner parts get the ids `instance/part` and alerts are shown on the instance. Parts inside blocks get their own footprints on the board; the port and the block itself have none.
- Block library in this browser (localStorage, key `elecvocad:subckt-library`): save a block with the blocks it uses, insert it into any project; inside a sheet a block cannot contain the sheet itself. Nothing is sent anywhere.
- Configurable bill of materials (Export → «Lista de componentes»): reference designators (footprint prefixes; off-board parts A, BB, TP and X), value, package (footprint name), quantity and component type; group by value or one row per part; instruments optional; choose the columns; CSV with the chosen columns (the default keeps the 1.0 header Nombre,Cantidad,Componente,Valor). The options are saved in localStorage (`elecvocad:bom`). Parts inside subcircuits are counted.
- Three examples: «Bode: filtro RC paso bajo» (1 kΩ and 100 nF; the corner 1/(2πRC) ≈ 1.59 kHz is measured at 1588 Hz in the app with 40 points per decade and within 1 % in the tests), «Barrido DC: curva del LED» (bench supply 0–5 V, 220 Ω, red LED, ammeter and voltmeter; about 13.5 mA at 5 V) and «Subcircuitos: dos etapas RC» (an RC block used twice; corner about 595 Hz = 0.374 / (2πRC), the value for two loaded RC stages).

### Changed
- The v1.7.0 e2e test for I2C, SPI and the encoder motor is split into four tests (it exceeded the 60 s budget on the CI runner). No change to the app.
- Measured on a desktop (Chromium): the Bode of the example takes about 41 ms and a 26-point DC sweep about 43 ms.

### Known simplifications
- The analyses use the simulator's own models and nodal solver, not a SPICE engine. The AC analysis is small-signal (linear around the operating point), so it does not show large-signal effects such as clipping.
- Not done: noise analysis (the simplified device models have no noise sources; the numbers would mislead) and distortion / THD (it would need a long periodic-steady-state transient plus an FFT, which the piecewise-linear diodes of the educational models do not support well).
- SPICE import skips `.subckt` definitions, P-channel MOSFETs, controlled sources (E, F, G, H), coupled inductors (K) and transient or AC command cards, and reports them. SPICE export leaves out the EV-1 program and the digital chips (no SPICE equivalent; they are listed as comments).
- A whole block is not placed on the PCB as one footprint (the parts inside are placed one by one). A library block cannot be edited in place: insert it, edit it in the project and save it again. Details in `specs/011-analysis-spice/spec.md`.

## [1.7.0] - 2026-12-07
### Added
- Interrupts in the sketch interpreter: `attachInterrupt(digitalPinToInterrupt(pin), fn, mode)`, `detachInterrupt`, `interrupts`, `noInterrupts` and `volatile`. INT0 and INT1 (D2 and D3) with modes `LOW`, `CHANGE`, `RISING` and `FALLING`, INT0 first and about 3 µs to enter. Handlers run between statements and inside `delay()`, so a short press is not missed; a press during `noInterrupts()` runs when `interrupts()` is called. A handler must be a `void` function without parameters (compile error otherwise) and `digitalPinToInterrupt(7)` stops with a "badInterrupt" error. ADR 0017.
- I2C and SPI in the interpreter. `Wire`: `begin`, `beginTransmission`, `write`, `endTransmission` (0 ok, 2 NACK on the address, 3 NACK on data, 4 other), `requestFrom`, `available`, `read`, with a 32-byte buffer. `SPI`: `begin`, `beginTransaction(SPISettings(clock, MSBFIRST | LSBFIRST, SPI_MODE0 … SPI_MODE3))`, `transfer`, `endTransaction`, `setBitOrder`, `setDataMode`, `setClockDivider`. Using either before `begin` is a runtime error. I2C is modelled per transaction (bus time ((1 + n) × 9 + 3) / 100 kHz, a synthesized SDA and SCL waveform for probes, devices matched by the nets of A4 and A5); SPI is bit-banged on D13, D11 and D12 so every pin edge is real. A `.hex` program uses the avr8js TWI peripheral, which records its transactions.
- `LiquidCrystal_I2C lcd(0x27 | 0x3F, cols, rows)` with `init` / `begin`, `backlight` / `noBacklight` and the usual LCD methods (backpack map P0 = RS, P1 = RW, P2 = E, P3 = backlight, P4–P7 = D4–D7; the backlight starts off).
- Debugger for sketches in the interpreter: a "⏯ Depurar" / "Debug" button in the toolbar. Breakpoints by clicking the editor gutter or typing a line, each with an optional condition (a C expression with the variables visible on that line); Continue, Pause and Step; a table of global and local variables with their type; a status line ("Detenido en la línea N · punto de ruptura | paso a paso | pausa"). An invalid condition or a line without a statement is reported on the breakpoint row and not armed. While the program is stopped the whole circuit freezes, so the simulated time stops.
- Instruments (they join the multimeter, oscilloscope and generator in the "Instruments" group of the parts panel): logic analyser (8 channels, 2 V threshold, 1 MΩ inputs, 10 µs to 100 ms per division), pattern generator (up to 64 hex bytes, 1–5000 steps per second, 5 V or 3.3 V high level, 50 Ω outputs), frequency counter (gate 0.1, 1 or 10 s; frequency, period, duty cycle and count; reset button; reads `tone()` within 0.1 %), I2C analyser (time, R/W, address, bytes, ACK or NACK), SPI analyser (mode 0–3, chip-select framing, MOSI and MISO bytes), voltmeter (10 MΩ) and ammeter (0.05 Ω shunt). Bench instruments have no PCB footprint.
- Three parts moved from 1.6.0: 8-bit I2C port expander (8574 and 8574A types, address pins A2–A0 giving 0x20–0x27 or 0x38–0x3F, quasi-bidirectional pins with a weak pull-up or a sink, open-drain INT on an input change), I2C character LCD (16 × 2 and 20 × 4, address 0x27 or 0x3F) and a motor with encoder (6 V, about 8000 rpm at the motor, 30 Ω winding, gearbox 1:20, 1:30, 1:48 or 1:100, 7, 11 or 20 pulses per motor revolution, quadrature A and B outputs with 10 kΩ pull-ups). The ten new parts (these three and the seven instruments) have Spanish and English names, a 2D drawing, a schematic symbol, their own 3D model and save/open; the expander (module header 1 × 13), the I2C LCD (1 × 4) and the encoder motor (1 × 6) have a PCB footprint.
- Six examples: "Interrupción: contador con pulsador", "Motor con encoder: rpm por interrupción" (low-side MOSFET with a flyback diode, potentiometer on A0), "LCD I2C: hola y segundos" (with the I2C analyser), "Expansor I2C: LED y pulsador", "SPI: registro de desplazamiento" (74HC595 on SCK and MOSI with the SPI analyser) and "Analizador lógico y generador de patrones" (no board; the counter reads 500 Hz; an LED with ammeter and voltmeter).

### Changed
- The code drawer keeps its fixed rows at full size (they never shrink) and the debugger panel scrolls.
- Measured wall time per simulated second on a desktop: encoder example about 0.43 ×, SPI 74HC595 example about 0.50 ×, logic-analyser example about 0.08 ×.

### Known simplifications
- Not modelled: hardware SPI for `.hex` programs; a logic-analyser or I2C-analyser waveform for I2C from a `.hex` (it records the transactions only); switch bounce; I2C clock stretching, 10-bit addresses and slave mode (`Wire.onReceive`, `Wire.onRequest`); watchpoints.
- Breakpoints inside interrupt handlers and inside functions called from expressions are ignored. The debugger is not available for `.hex` programs.
- Interrupts exist only on D2 and D3 and have no latency jitter. Details in `specs/010-debug-instruments/spec.md`.

## [1.6.0] - 2026-12-07
### Added
- 37 new parts, each with Spanish and English names, a 2D drawing, its own procedural 3D model, a through-hole footprint for the PCB view (except the bench supply, which is off-board), a schematic symbol and save/open. ADR 0016.
- Sensors (live control in the inspector while the simulation runs): photodiode, ambient light module, flex sensor, force sensor, PIR motion module, soil moisture module, tilt switch, gas module (heater, analog and threshold outputs) and an infrared receiver.
- Infrared receiver with a remote in the inspector (keys 0–9, OK, arrows, ✱ and #): it sends NEC-format frames (9 ms leader, 4.5 ms space, 32 bits LSB first, stop mark) with their own command codes 0x00–0x10 and address 0x00; `pulseIn` measures the frame exactly.
- Passives and controls: zener diode (2.7–12 V), DIP switch (4 or 8 positions), 4 × 4 keypad and pin header (1 × 2 … 1 × 10). The capacitor gains a type (automatic, ceramic or electrolytic) that decides polarity and the reverse-voltage alert. LEDs come in 3, 5 and 10 mm (the 3D lens and the footprint outline follow).
- Semiconductors: P-channel MOSFET (TO-92 or TO-220, two pin orders), Darlington transistor (TO-220), dual comparator with open-collector outputs (DIP-8), optocoupler (DIP-4, current transfer ratio 100 %), dual H-bridge (DIP-16), 5 V and 3.3 V voltage regulators (with a power alert above 1.5 W or 1.5 A), DPDT relay (5 V or 12 V coil) and a dual 556-type timer (DIP-14).
- 74HC-type logic: Schmitt-trigger inverters (×6), dual D flip-flop with preset and clear, dual JK flip-flop with clear, octal transparent latch with output enable, dual 4-bit binary counter, decade Johnson counter with ten decoded outputs, 4-bit full adder and BCD to seven-segment latch/decoder/driver. The usual family number appears in the inspector as a reference.
- Outputs and power: addressable RGB LEDs (one LED, stick of 8, ring of 12 or 16; the pixels glow in 3D), incandescent bulb (6 V or 12 V, glows in 3D), vibration motor, gear motor (ratio 48 or 120, speed in rpm), four-digit multiplexed seven-segment display, adjustable bench supply (0–30 V, current limit, CV/CC indicator), solar cell or six-volt panel with a light slider and fruit battery (lemon or potato, 1–4 cells).
- `LedStrip` in the sketch interpreter (`#include <LedStrip.h>`, `LedStrip name(count, pin)`; `begin`, `show`, `clear`, `setPixelColor` with 2 or 4 arguments, `getPixelColor`, `fill`, `setBrightness`, `getBrightness`, `numPixels`, `Color`): an own API, with the strip's DIN wired directly to the board pin. A `.hex` program drives the same strips through the real pin: the 800 kHz bit timing is decoded from the pin edges and chained through DOUT → DIN.
- The analog solver's MOSFET element supports the P channel.
- Eight examples: motion alarm (PIR and buzzer), keypad lock, 7805 from a 9 V battery, 555 clock into a 4017 chaser, BCD to seven segments, addressable LED ring rainbow, IR remote decoder on the serial monitor and a four-digit counter.

### Changed
- The parts panel gains two groups, "Sensors" (the photoresistor, temperature and ultrasonic sensors move into it) and "Digital logic" (the 1.2.0 gates move into it); the other groups list the new parts; search finds them by generic name, family number and Spanish or English keywords.

### Fixed
- The slide switch now follows its live position during the simulation. Before, toggling it while the circuit was running had no electrical effect until the next start.

### Known simplifications
- Sensor laws are generic typical curves, not a particular manufacturer's. The PIR output follows the motion control (no hold time or retrigger). The IR remote sends NEC frames only, with its own key codes and no repeat codes.
- Logic parts use the 1.2.0 device model: threshold at half the supply (Schmitt inverters with hysteresis), 50 Ω outputs, no propagation delays, set-up or hold times. The regulator is an ideal series element with a fixed dropout and quiescent current, without thermal shutdown. Motors are resistive loads with speed proportional to voltage (no inertia, back-EMF or stall model). Addressable LEDs draw a fixed 1 mA each.
- Sketches that use a third-party LED-strip library do not run in the interpreter; they run from a compiled `.hex`.
- The I2C port expander, the I2C character LCD and the motor with encoder move to 1.7.0 (P-407: they need I2C and interrupts in the interpreter). TO-126, DIP-600 widths and SMD packages move to 1.10.0 (P-410). Details in `specs/009-more-components/spec.md`.

## [1.5.0] - 2026-12-07
### Added
- PCB view: a fourth view ("PCB") next to 2D, 3D and Schematic, built from the same circuit and saved in the project (optional `pcb` field; older projects open unchanged). ADR 0015.
- Own through-hole footprints for every part that goes on a board, following its variant: axial resistor pitch by power rating (7.62–20.32 mm), axial diode and inductor, radial capacitor (2.54 or 5.08 mm by can size), LEDs, TO-92 and TO-220 in the chosen pin order, DIP-8/14/16 with 7.62 mm rows, 6 × 6 mm push button, seven-segment display, relay, headers for the LCD, the ultrasonic sensor and the servo, terminal blocks for batteries and the motor. Pin 1 is square. Breadboards and instruments stay off the board; the nets that reach the EV-1 become a pin header (J1).
- Placement on a 1.27 mm grid (drag, R rotates), board size 10–300 mm, tracks on top and bottom copper (T draws, L switches layer, widths 0.25–3 mm, Del deletes), ratsnest of the connections still to route; all undoable.
- Simple design-rule check: clearance (0.25 mm), minimum width, copper to edge, parts outside the board, overlapping footprints, unrouted connections, loose track ends and shorts, listed in the side panel and marked on the board.
- Export of Gerber RS-274X (top and bottom copper, top and bottom solder mask, top silkscreen, outline) and an Excellon drill file in one ZIP, written by own code in the browser.
- Example "PCB: LED and battery", routed on both layers with a clean DRC; it opens the PCB view.
- Development dependency `@tracespace/parser` (MIT) reads the exported files back in the tests. It is not part of the app.

### Known simplifications
- **The exported files have not been checked by a board maker.** They are validated by an independent parser in the tests; review the board in the maker's viewer before ordering it.
- Through-hole only: no SMD, vias, copper pours, autorouter or bottom-side parts (P-410). The solder mask is a fixed 0.1 mm expansion; the silkscreen has outlines and pin-1 marks but no reference text. Footprints are generic; real parts may differ. Details in `specs/008-pcb-editor/spec.md`.

## [1.4.0] - 2026-12-07
### Added
- The 3D catalogue offers all sixteen shapes again: box, cylinder, sphere, cone, pyramid, wedge, roof, half sphere, torus, tube, paraboloid, polygon, star, heart, gear and text (ADR 0014). Box and cylinder, the enclosure shapes, stay first. The app still opens in Circuit mode.
- Five 3D examples under the shapes ("3D examples"): house, rocket, key ring, pair of gears and snowman. Each inserts editable shapes (holes already grouped with their solid) beside what is on the plane; one undo removes it. Together they use every shape.

### Known simplifications
- The examples are fixed scenes with typical sizes; they do not take part in search or favourites. Details in `specs/007-3d-shapes/spec.md`.

## [1.3.0] - 2026-12-07
### Added
- Character LCD (new part in Actuators): 16-pin module in 16 × 2 and 20 × 4 sizes with blue or green backlight. Own model of the HD44780-type controller (4- and 8-bit bus, cursor, blink, display shift, eight custom glyphs) and own 5 × 7 font. Contrast follows the V0 voltage; the backlight is an LED. The text shows in 2D and on the 3D module.
- `LiquidCrystal` in the sketch interpreter (`#include <LiquidCrystal.h>`, 6/7/10/11-argument constructors, `begin`, `print`, `setCursor`, `createChar`, scrolling, cursor and blink). It toggles the real pins with the controller's timing, so wrong wiring shows garbage or nothing; `.hex` programs drive the same LCD.
- Ultrasonic distance sensor (in Basics; VCC, TRIG, ECHO, GND): the echo lasts the round trip of sound at the set distance (2–400 cm) and air temperature; a distance slider in the inspector works during the run. `pulseIn()` measures the echo exactly.
- Several boards at once (up to four EV-1), each with its own program and clock. A wire from TX (D1) of one board to RX (D0) of another carries the bytes at the sender's baud rate. Each board has its own serial monitor.
- Serial plotter: a "Plotter" tab next to the serial monitor draws the numbers of each printed line (plain or `label:value`), up to six series over the last 300 lines.
- Five starter tutorials in a new "Starter tutorials" section: first LED, push button, measuring with the multimeter, first program and reading a button. Each opens a prepared circuit with five steps and a goal that the simulation checks.
- Four examples: LCD greeting and seconds counter, ultrasonic distance, two boards over serial, sine and cosine on the plotter.
- ATtiny85 evaluation (ADR 0013): the avr8js core runs 8-pin AVR code with the chip's register map (test included); the part is deferred to P-302 because there is no compiler for it in the browser and avr8js lacks its USI, Timer1 and ADC.

### Known simplifications
- LCD and sensor signal pins are connected to the board pin on the same net when the simulation starts; a level driven by something other than a board does not reach them, and rewiring needs a restart. The LCD has no busy flag and no reads. Edges and bytes between boards are seen up to 50 µs late (1 ms with a `.hex` board). Details in `specs/006-lcd-boards-plotter/spec.md`.

## [1.2.0] - 2026-12-07
### Added
- Schematic view: a third view ("Schematic") next to 2D and 3D, generated from the circuit's connections. One symbol per part (breadboards are left out), ground and supply symbols, the other nets joined with orthogonal lines; it follows every change and can be exported as SVG. Read only; editing stays in 2D.
- Integrated circuits (new "Integrated circuits" group) in DIP packages that straddle the breadboard gap: AND, OR, NAND, NOR and XOR gates (×4, DIP-14), NOT inverters (×6, DIP-14), 555 timer (DIP-8), operational amplifier (DIP-8) and a 595-type shift register (DIP-16). Generic names; the usual family number (74HC08, 555, 74HC595 …) appears in the inspector as a reference.
- Seven-segment display (common cathode or common anode, LED colour) and a changeover relay (5 V or 12 V coil) with coil inductance, pull-in and drop-out.
- `shiftOut()`, `shiftIn()`, `MSBFIRST` and `LSBFIRST` in the sketch interpreter.
- Six examples: 555 blinker, non-inverting op-amp amplifier on the oscilloscope, shift register counting on eight LEDs, seven-segment counter, relay driven by a transistor with a flyback diode, AND gate truth table with two switches.
- 2D drawings and 3D models of the new parts; the seven-segment display lights its segments in both views.

### Fixed
- Time-domain solver: changing the step size in the middle of a run now rebuilds the matrix (it kept the capacitor and inductor conductances of the previous step). It did not affect 1.1.0 circuits, which never changed the step during a run.

### Known simplifications
- Logic chips: one threshold at half the supply, outputs with a fixed 50 Ω resistance and about 1 ns delay per settling pass; no setup, hold or propagation times. The op-amp has no slew rate or bandwidth limit and its output current does not flow through its supply pins. Relay contacts do not bounce. The schematic keeps the breadboard arrangement and its lines may cross. Details in `specs/005-schematic-and-ics/spec.md`.

## [1.1.0] - 2026-12-07
### Added
- Time-domain (transient) simulation for circuits that contain a capacitor, inductor, transistor, signal generator or oscilloscope: own modified-nodal-analysis solver with BDF2 integration and Newton–Raphson (ADR 0010). Circuits without these parts keep the 1.0 DC path and the same results.
- New parts with Spanish/English names, 2D drawing, 3D model, inspector and save/open: capacitor (ceramic below 1 µF, electrolytic with polarity from 1 µF), inductor, NPN and PNP transistors, N-channel MOSFET (new "Semiconductors" group), signal generator (sine, square, triangle; frequency, amplitude and offset editable while simulating) and a two-channel oscilloscope (automatic vertical scale per channel, manual time base 10 µs/div–1 s/div, rising-edge trigger on CH1).
- Part variants: resistors have a power rating (⅛–2 W) that sets their size and lead span; capacitors a voltage rating (6.3–400 V), with electrolytic cans sized by capacitance × voltage; NPN, PNP and N-MOSFET a package (TO-92 small signal or TO-220 power, with their own current and power limits) and a pin order (EBC/CBE/BCE, GDS/SGD), because real parts differ between manufacturers. Alerts when a resistor or transistor exceeds its power rating or a capacitor its voltage rating. Projects saved before keep ¼ W, 25 V and the previous pin order.
- Value fields accept SI prefixes (`10u`, `4,7 µF`, `100n`, `1 kHz`).
- Four examples: RC charge, transistor as a switch, RC filter with an AC signal, RLC ringing.
- EV-1 pins drive time-domain circuits with real waveforms (PWM, `tone`, servo pulses).
- Alerts for a reverse-biased electrolytic capacitor and for transistor overcurrent.
- Reference tests with explicit tolerances: RC and RL (±0.5 %), RLC period (±1 %) and decay (±3 %), RC filter gain (±2 %) and phase (±2°), NPN/PNP/MOSFET switching, β in the active region (±5 %).

### Changed
- The simulation disclaimer now says "DC, time domain and digital".
- The status bar says "1 alert" / "1 aviso" in the singular.

### Known simplifications
- Variant sizes and limits are generic typical values, not a specific part; heating is not simulated (over-rating warns, it does not damage the part).
- Fixed step (≤ 20 µs, smaller for fast sources and LC circuits), no adaptive error control. Generic transistor and MOSFET parameters, ideal capacitors and inductors, LEDs and diodes with the 1.0 piecewise-linear model. Not a SPICE engine. Details in `specs/004-transient-analysis/spec.md`.

## [1.0.2] - 2026-12-07
### Changed
- `README.md` is now in English and `README.es.md` holds the Spanish version; both link to each other and keep the non-affiliation and trademark notices. They now describe the 3D view of the circuit and the EV-1 "Generate case" dialog, which were already in the app.
- Language picker: a globe icon and the full language names ("Español" / "English") with a bilingual label (*Idioma / Language*), in both Circuit and 3D design modes. Spanish stays the default and the choice is remembered after a reload.
- `check:compliance` also allows the reference-product notice in `README.es.md` (exact file name only); nothing else changed in the check.

### Fixed
- Text that stayed in Spanish with English selected: the Perspective/Orthographic button, the "(Supr)" key in the Delete tooltip, default names of new shapes and groups, the "Hola" text preset (now "Hello"), built-in theme names, terminal names in tooltips and alerts (anode, cathode, common, wiper, signal), the AA cell voltage, the simulation clock's decimal separator and the quotation marks in catalogue messages.
- Error messages in English when English is selected: opening a project file, importing STL/OBJ/SVG, loading a `.hex` file, unsupported default parameters in sketches, and missing projects or pieces.
- The example sketches (blink, traffic light, button, potentiometer, servo, melody and the empty sketch) have English comments and identifiers when English is selected.

## [1.0.1] - 2026-12-07
### Fixed
- EV-1 enclosure: the posts are wider than the board's mounting holes, so the board rests on them, and have a pilot hole for M3 screws.
- EV-1 enclosure: the USB-C and DC jack openings also have tolerance below the connector.
- EV-1 lid: header windows and the RESET hole line up once the lid is turned over, and the lip no longer hits the DC jack.
- EV-1 board: the mounting hole next to SCL overlapped the header; it moved to 5.08 mm from the connector edge.
