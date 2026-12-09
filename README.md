# Elecvocad

**English** · [Español](README.es.md)

![Elecvocad](public/brand/logo.svg)

**Circuit simulator with the EV-1 board and a 3D view.** · *Simulador de circuitos con placa EV-1 y vista 3D.*

An open-source simulator that runs entirely in the browser, made for beginners, classrooms and makers: build circuits on a breadboard, program the EV-1 board with blocks or code, measure with the multimeter and see the result in real time. The app opens straight in **Circuit** mode with a ready-to-run example (Blink on the EV-1). 3D serves the circuits: a 3D view of the circuit itself, a printable case for the EV-1 and custom enclosures (box, cylinder holes and text, exported as STL). No account, no server and no data sent anywhere: everything is stored in your browser.

> **Non-affiliation notice (EN).** Elecvocad is an independent project inspired by the way educational 3D and electronics editors such as Tinkercad work. It is not affiliated with, sponsored by, or endorsed by Autodesk, Inc. Tinkercad and Autodesk are trademarks of Autodesk, Inc. Elecvocad does not use any code, assets, icons, fonts, text, or services from that product.
>
> **Aviso de no afiliación (ES).** Elecvocad es un proyecto independiente inspirado en la forma de trabajar de editores educativos de 3D y electrónica como Tinkercad. No está afiliado, patrocinado ni respaldado por Autodesk, Inc. Tinkercad y Autodesk son marcas comerciales de Autodesk, Inc. Elecvocad no usa código, recursos, iconos, fuentes, textos ni servicios de ese producto.
>
> **Trademark note (EN).** Arduino is a trademark of Arduino SA. Elecvocad is not affiliated with, associated with, authorized by, or endorsed by Arduino SA. The EV-1 board is an original Elecvocad design that is pin- and sketch-compatible with Arduino Uno (ATmega328P).
>
> **Nota de marca (ES).** Arduino es una marca registrada de Arduino SA. Elecvocad no está afiliado, asociado, autorizado ni respaldado por Arduino SA. La placa EV-1 es un diseño propio de Elecvocad, compatible a nivel de pines y de sketches con Arduino Uno (ATmega328P).

![An RLC circuit rings on the oscilloscope next to the EV-1 board and a breadboard running Blink: the function generator drives the inductor and the capacitor, and the screen shows the damped wave](docs/img/readme/en/oscilloscope.webp)

![Isometric 3D view of the same bench: the EV-1 board, the breadboard with Blink, the function generator, the oscilloscope and a 555 blinker with its battery and wires](docs/img/readme/en/circuit-3d.webp)

![Multimeter measuring a series circuit](docs/img/multimeter.png)

![EV-1 block editor](docs/img/blocks.png)

The first two screenshots show the English interface in the default "Taller de cobre" (copper workshop) light theme; the multimeter and the block editor show the Spanish default. The PCB and 3D editor screenshots are in their sections below.

**Language.** The interface is in Spanish by default and fully available in English. Pick the language with the globe selector at the top right (*Idioma / Language*, in both Circuit and 3D design modes); the choice is remembered in the browser. Agents and contributors: start with [AGENTS.md](AGENTS.md) and [STATUS.md](STATUS.md).

## Circuits (the heart of the app)

The app opens in **Circuit** mode, with the Blink example running on the EV-1. Switch to **3D design** with the [3D design | Circuit] switch at the top. The circuit is saved in the same project as the 3D design.

- 830- and 400-point breadboards whose strips and rails connect like real ones; the strip is highlighted on hover.
- Parts: resistor (editable value and color bands), capacitor (ceramic or electrolytic), inductor, NPN, PNP and Darlington transistors, N- and P-channel MOSFETs, colored (3, 5 or 10 mm) and RGB LEDs, diode, zener, 9 V, AA ×1–4 and coin-cell batteries, push button, slide switch, DIP switch, 4×4 keypad, pin header, potentiometer, photoresistor, temperature sensor, ultrasonic distance sensor, buzzer, servo, DC, gear and vibration motors, bulb, multimeter (V, A, Ω), signal generator, two-channel oscilloscope, bench supply, solar cell, fruit battery, logic gate chips (AND, OR, NAND, NOR, XOR, NOT), 555 and 556 timers, operational amplifier, 595-type shift register, seven-segment displays (one or four digits), relays (changeover or double), character LCD (16×2 or 20×4) and the **EV-1 board** (ATmega328P).
- Wires by click or drag, 10 colors (keys 0–9), bends, move, rotate (R), duplicate (Ctrl+D), delete (Del), undo/redo.
- Real-time DC simulation (Ctrl+Enter): an LED that lights up, warns (> 20 mA) or burns out (≥ 100 mA), short circuits, unconnected legs, polarity, pin overcurrent (> 40 mA). A "Check" panel before simulating.
- **Time-domain simulation** (since 1.1.0) when the circuit has a capacitor, inductor, transistor, generator or oscilloscope: capacitors charge, RLC circuits ring, transistors switch loads, and the **oscilloscope** shows two channels with automatic vertical scale and a time base you set (10 µs/div to 1 s/div). It is an educational model with generic parameters and a fixed step, not a SPICE engine.
- **Schematic view** (since 1.2.0): the same circuit drawn as a schematic with its own symbols, ground and supply symbols and the real connections (breadboards left out); it updates with the circuit and exports SVG. Logic chips, the 555, the shift register (`shiftOut()`) and the relay react to every edge of the board's pins.
- **PCB view** (since 1.5.0): a basic printed circuit board editor built from the same circuit. Own through-hole footprints that follow the part variant (resistor pitch by power rating, transistor pin order, capacitor size, DIP rows), the EV-1 nets as a pin header, drag on a 1.27 mm grid and rotate, tracks on the top and bottom copper, a ratsnest of the connections still to route and a simple rule check (clearance, width, edge, outside the board, overlap, unrouted, loose ends). **Export Gerber and drill files** as a ZIP (copper, solder mask, silkscreen, outline, Excellon). The files are read back by an independent parser in the tests, but **no board maker has verified them**: review the board before ordering it. Vias, pours, SMD and the autorouter arrived in 1.10.0 (below).
- **Advanced PCB** (since 1.10.0): **vias** (V, or L while routing to change layer), **copper pours** for a net with clearance and island check, **keep-out areas**, **teardrops**, **M3 mounting holes**, a «PCB mounting» property per part (**SMD** 0805, 1206, SOD-123, SOIC-8; wide DIP; transistors in TO-126 and SOT-23), **bottom-side parts** (B), an own **autorouter** for the connections left (one undo step; no rip-up, so a dense board can keep a few), a **3D board view** with a generic body per part, an **enclosure** STL from the board outline, and **pick-and-place CSV** and **IPC-D-356** files next to the Gerber ZIP (now with paste, bottom silkscreen and a non-plated drill file). None of these files has been verified by a board house, an assembler or a test house. STEP export was evaluated and is not offered (no browser STEP kernel under an allowed licence). Example «Advanced PCB: SMD 555».


  ![The advanced SMD 555 example on a 46 × 32 mm board, routed on both copper layers with vias, mounting holes and a keep-out area: no unrouted connections and a clean design-rule check](docs/img/readme/en/pcb-2d.webp)

  ![The same board in the 3D board view, with a generic body for each part](docs/img/readme/en/pcb-3d.webp)

- **LCD, sensors and several boards** (since 1.3.0): the character LCD with `LiquidCrystal` (own controller model and font), the ultrasonic sensor with `pulseIn()`, up to four EV-1 boards at once, each with its own program, talking over a TX → RX wire, a serial monitor per board and a **serial plotter** that graphs the numbers a sketch prints.
- **Starter tutorials** (since 1.3.0): five short guided circuits for newcomers (first LED, push button, multimeter, first program, reading a button), each with five steps and a goal the simulation checks.
- **More components** (since 1.6.0, 37 new parts): sensors with a live control in the inspector (photodiode, ambient light, flex, force, PIR motion, soil moisture, tilt, gas), an **infrared receiver with a remote** that sends NEC frames of exact timing, zener, P-channel MOSFET, Darlington, comparator, optocoupler, H-bridge, 5 V and 3.3 V regulators, 74HC-type logic (Schmitt inverters, D and JK flip-flops, latch, counters, adder, BCD to seven-segment decoder), **addressable RGB LEDs** (one, stick of 8, rings of 12 or 16, with an own `LedStrip` class in the sketch and the bit timing decoded from a `.hex`), bulb, gear and vibration motors, a four-digit display, an adjustable bench supply with current limit, a solar cell and a lemon or potato battery. Each has its own 2D drawing, 3D model, PCB footprint and schematic symbol.
- **Debugging and instruments** (since 1.7.0): a **debugger** for sketches (the "Debug" button in the toolbar) with breakpoints set from the editor gutter or by line number, optional conditions written in C, Continue, Pause and Step, and a table of global and local variables; the whole circuit freezes while the program is stopped. The sketch interpreter gains **interrupts** (`attachInterrupt` on D2 and D3 with LOW, CHANGE, RISING and FALLING), **I2C** (`Wire`), **SPI** and `LiquidCrystal_I2C`. New instruments: a **logic analyser** (8 channels), a **pattern generator**, a **frequency counter**, **I2C and SPI analysers**, a voltmeter and an ammeter. Ten new parts: an 8-bit I2C port expander, a character LCD with an I2C backpack and a **motor with encoder** (plus the seven instruments), each with its own 2D drawing, 3D model and schematic symbol (the board parts also have a PCB footprint). Debugging works on sketches in the interpreter, not on a `.hex`; hardware SPI for a `.hex` is not modelled.
- **Analysis and exchange** (since 1.8.0): the **Analysis** dialog (toolbar button) runs a **DC sweep** of a source or a component value, a small-signal **frequency response (Bode)** with gain in dB, phase and the −3 dB corner, and a **parameter sweep** (a family of curves), plots them as SVG in the theme colours and saves the data as CSV and the plot as SVG. They use the simulator's own solver, not a SPICE engine. A **SPICE netlist** (`.cir`) can be exported and imported from the Export menu, with generic models only; lines the importer does not know (`.subckt`, P-channel MOSFETs, controlled sources, command cards) are listed with their line number and skipped. **Subcircuits and hierarchical sheets**: select parts and ports, "Make subcircuit", open its sheet with its own undo history and a breadcrumb bar; every copy follows, blocks nest up to four levels and can be saved in a library kept in the browser. The **bill of materials** is now configurable (reference designators, value, package, quantity, grouping, columns, CSV). There is no noise or distortion analysis.
- **Real part variants:** resistors by power rating (⅛–2 W, with their size), capacitors by voltage rating and kind, LEDs by size, transistors by package (TO-92 or TO-220) and pin order, with warnings when a part goes over its rating.
- **3D view of the circuit** (2D/3D toggle or the V key): generated from the same circuit, with procedural models of the EV-1, breadboard, LED (it glows in 3D while lit in the simulation), resistor with color bands, push button, potentiometer, servo, batteries, diode, RGB LED, capacitor, inductor, transistors, generator, oscilloscope, DIP chips, seven-segment display (its segments light), relay, character LCD (shows its text), ultrasonic sensor and wires; other parts appear as simple blocks. Top, isometric and front cameras. Editing stays in 2D.
- **Generate case** for the EV-1 (parts panel, "Cases / accessories"): a printable enclosure with posts for M3 screws, openings for USB-C and power and an optional lid; adjustable wall and clearance, live 3D preview and STL export (base and lid). It prints without supports.
- Programming the EV-1: **Text** (a C/C++ subset for `.ino` sketches, errors with the line number), **Blocks** and **Blocks + Text** (Blockly), or **Load firmware (.hex)** compiled elsewhere and run with avr8js. Serial monitor with input. Export `.ino` and the parts list (CSV).
- 12 original examples: LED and battery, series and parallel, blink, traffic light, push button, potentiometer → LED, servo, melody, RC charge, transistor as a switch, RC filter with an AC signal and RLC ringing; more for the IC, LCD, sensor, PCB, 1.6.0, 1.7.0 and 1.8.0 parts and analyses (motion alarm, keypad lock, 7805 from a 9 V battery, 555 into a 4017, BCD to seven segments, LED ring rainbow, IR remote decoder, four-digit counter, interrupt push-button counter, encoder motor rpm, I2C LCD, I2C expander, SPI shift register, logic analyser with pattern generator, Bode of an RC low-pass, DC sweep of an LED, two RC stages as subcircuits). With English selected, the example sketches come with English comments and names.

Details: [docs/PHASE2-CIRCUITS.md](docs/PHASE2-CIRCUITS.md) (what is implemented), [docs/FIRMWARE-COMPILE.md](docs/FIRMWARE-COMPILE.md), [docs/PHASE2-MILESTONES.md](docs/PHASE2-MILESTONES.md), [docs/ACCEPTANCE-PHASE2.md](docs/ACCEPTANCE-PHASE2.md). What remains for 1.1 is in [ROADMAP.md](ROADMAP.md). Most project documentation is written in Spanish; `AGENTS.md`, `STATUS.md` and `ROADMAP.md` are in English.

The EV-1 board is pin- and sketch-compatible with Arduino Uno (ATmega328P); see the trademark note at the top of this README.

## 3D design (enclosures for your circuits)

The catalogue starts with what an enclosure needs: **box** (with bevel) and **cylinder** (also as a hole, for LED, cable or screw holes). Since 1.4.0 it offers all sixteen shapes again: sphere, cone, pyramid, wedge, roof, half sphere, torus, tube, paraboloid, polygon, star, heart, a parametric **gear** and **text** (a 5×7 font made for the project, following the usual 5×7 bitmap convention); 1.9.0 adds a capsule, a hex nut, an arrow and a cross (20 shapes). Six **3D examples** under the shapes (house, rocket, key ring, pair of gears, snowman and a workbench) insert editable scenes that use them.

- **Workplane** with a configurable grid (free, 0.1–10 mm), plane size 10–1000 mm, millimetres or inches; an **alternative workplane** on any face (W) and a button to go back to the base plane.
- **Ruler** (R) with editable X/Y/Z offsets and a symmetric mode.
- **Selection** by click, Shift+click, box and Ctrl+A.
- **Move, rotate and scale** with handles (grid snapping, 15°/45°), by dragging the shape body on the plane (with grid snapping; Alt copies), arrow keys and exact values in the inspector.
- **Solid / hole**, **group** (union with hole cutting, bundle without merging, intersection) and **ungroup**, with robust CSG (manifold-3d).
- **Align**, **mirror**, **duplicate and repeat** (linear and circular patterns), copy/cut/paste, Alt+drag to copy, drop to plane, lock, hide, see-through, color and **notes** (N) anchored to a point.
- **Undo/redo** (200 steps).
- **Drawing tools** (since 1.9.0): **draw** freehand, with straight lines or with a smooth curve on the workplane (P key or Draw menu) and **extrude** the outline (or give an open line a width) or **revolve** it around its left edge (10–360°) from the inspector; the drawing stays an editable shape. **Measure** (K) between two points on faces or on the plane, with distance and ΔX ΔY ΔZ. **Put on a face** (O) rests the selection on a clicked face; the status-bar checkbox "On faces" does the same for new shapes (off by default). **Quick group editing** (double-click a group or E) opens its parts in place and puts them back when you press Done.
- **Version history** (since 1.9.0, "Versions" button): automatic snapshots at most every 5 minutes while you edit plus manual ones with a name, 30 per project, restored as one undo step; kept only in this browser.
- **Block and brick views** (since 1.9.0, view toolbar): see the model as voxels or as bricks (the project's own design, no studs); a view only, shapes stay editable.
- **3D code blocks** (since 1.9.0, "3D blocks" button): build shapes with Blockly blocks (add a shape at x y z with a size and a turn, loops, math, variables); the program is interpreted from its saved JSON, no code is generated, and it is saved in the project. No "if" blocks yet.
- **Physics lab** (since 1.11.0, "Physics lab" button in the toolbar): gravity, a floor, five generic materials (wood, plastic, metal, rubber, ice), moving and fixed shapes, initial speed, hinges with an optional motor (rpm and maximum torque), fixed joints and springs. "Simulate" records the run with the Rapier engine (Apache-2.0, loaded only when used); play it back on a timeline with paths, apply any moment to the design as one undo step, and export the data as CSV. An example with a ramp, balls, a pendulum, a turntable and a spring is one click away. The setup is saved in the project.
- **Local projects**: autosave, a project list (create, open, rename, duplicate, delete) in IndexedDB, and save/open `.elecvocad.json` files.
- **Import** STL (binary/ASCII), OBJ and SVG (extruded), choosing the units. **Export** binary/ASCII STL, OBJ, glTF (.glb), SVG (top view), **SVG for laser cutting** (since 1.9.0: top silhouette or a slice at a height, parts in a row or in place, red hairline, real millimetres) and **3MF** (since 1.9.0: one object per part with its colour, written with an own ZIP writer from the published 3MF specification; no compression or print settings). Holes and hidden shapes are not exported; solids are merged into a watertight mesh.
- Interface in **Spanish** (default) and **English**. Default visual theme **Taller de cobre** (copper workshop) in light (paper and copper), with a night variant; it can be switched to Classic, Engineering blueprint or Block box (`?theme=`, `?scheme=` or the status-bar selectors). Appearance follows `prefers-color-scheme` unless chosen manually. Self-hosted Inter and IBM Plex Mono fonts (OFL-1.1), no external requests. Logo and favicon ("Muesca" variant) in `public/brand/` (see [docs/BRANDING.md](docs/BRANDING.md)).

![The 3D editor with the shapes panel (20 basic shapes) and the workbench example on the workplane](docs/img/readme/en/editor-3d.webp)

Detailed status of each acceptance criterion: [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md).

## How to run it

Requirements: Node.js 20+ and npm.

```bash
npm install
```

```bash
npm run dev
```

The dev server runs at http://localhost:5173.

| Command | What it does |
|---|---|
| `npm test` | Unit tests (Vitest) |
| `npx playwright install chromium`, then `npm run test:e2e` | End-to-end tests in Chromium (Playwright) |
| `npm run build` | Type check and production build in `dist/` (static site) |
| `npm run preview` | Serves the build |
| `npm run licenses` | Regenerates `THIRD_PARTY_LICENSES` and fails on disallowed licenses |
| `npm run check:compliance` | Looks for third-party trademarks outside the READMEs (`README.md`, `README.es.md`), secrets and personal data (files and git history) |
| `npm run check:brand` | Fails if a third-party board brand name appears in the UI sources or in the bundle (`scripts/check-brand-ui.mjs`) |
| `npm run check:theme` | Fails on hex/rgb/hsl colors outside `src/theme/` (3D and circuits UI) |
| `npm run check` | Types + unit tests + licenses + compliance + brand + theme |
| `npm run perf:csg` | Quick CSG performance test (a plate with 36 holes, generous threshold) |

The build is a static site: it can be served from any file host. It uses relative paths by default; to serve it under a fixed sub-path (for example GitHub Pages at `https://<user>.github.io/elecvocad/`) use `BASE_PATH=/elecvocad/ npm run build`. `scripts/smoke-preview.mjs` checks a production build served with `vite preview` (WASM, fonts, Blockly media, simulator, CSP).

**Continuous integration.** `.github/workflows/ci.yml` runs `npm run check`, the CSG performance test, the build and the Playwright e2e suite (Chromium) on every push to `main`, on every pull request and on manual dispatch. `.github/workflows/pages.yml` publishes the demo to GitHub Pages from `main` once Pages is enabled for the repository (source: GitHub Actions).

## Keyboard shortcuts

Ctrl = Cmd on Mac. Shortcuts do not fire while you type in a field. They are also listed in the help (? button).

| Action | Shortcut |
|---|---|
| Undo / Redo | Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) |
| Copy / Cut / Paste | Ctrl+C / Ctrl+X / Ctrl+V |
| Duplicate and repeat | Ctrl+D |
| Delete | Del / Backspace |
| Select all / none | Ctrl+A / Esc |
| Add to or remove from the selection | Shift+click or box |
| Merge / Bundle / Split | Ctrl+G / Ctrl+B / Ctrl+Shift+G |
| Hole / Solid / See-through | H / S / T |
| Lock / Hide / Show all | Ctrl+L / Ctrl+H / Ctrl+Shift+H |
| Align / Mirror | L / M |
| Drop to plane | D |
| Workplane / on the selection | W (Shift on click flips it) / Shift+W |
| Ruler | R |
| Note | N |
| Draw freehand (3D) / Measure / Put on a face / Edit group | P / K / O / E |
| Fit / Home view | F / Home |
| Move / rotate / scale handles | 1 / 2 / 3 |
| Move 1 step / 10 steps / in Z | Arrows / Shift+arrows / Ctrl+↑↓ |
| Rotate in 45° steps | Shift while rotating |
| Copy while dragging | Alt+drag |
| Save file / Open file | Ctrl+S / Ctrl+O |
| Orbit / Pan / Zoom | Right drag / middle drag (or Shift+right) / wheel or + − |
| Start or stop the simulation (circuits) | Ctrl+Enter |
| 2D / 3D view of the circuit (circuits) | V |
| Color of the selected wire (circuits) | 0–9 |

## Documentation

- [STATUS.md](STATUS.md): current state and known issues · [ROADMAP.md](ROADMAP.md): what comes next · [AGENTS.md](AGENTS.md): contribution rules (people and agents) · [specs/](specs/README.md): living specifications · [docs/decisions/](docs/decisions/README.md): architecture decision records (ADR).
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): implemented architecture (3D and circuits).
- [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md): phase 1 acceptance criteria and their status.
- [docs/COMPLIANCE.md](docs/COMPLIANCE.md): licenses, trademarks and automated checks.
- [docs/PHASE2-CIRCUITS.md](docs/PHASE2-CIRCUITS.md): what the circuit editor really does in 1.0.
- [docs/PHASE2-MILESTONES.md](docs/PHASE2-MILESTONES.md): phase 2 milestones and status.
- [docs/ACCEPTANCE-PHASE2.md](docs/ACCEPTANCE-PHASE2.md): the circuit criteria (104 from 1.0, plus those added since) and their tests.
- [docs/FIRMWARE-COMPILE.md](docs/FIRMWARE-COMPILE.md): the EV-1 compiler and the supported subset.
- [docs/THEMING.md](docs/THEMING.md): how to register and apply a color theme · [docs/BRANDING.md](docs/BRANDING.md): logo and brand files.
- [ROADMAP.md](ROADMAP.md): the phased plan 1.1.0–1.11.0 (time domain and oscilloscope are in 1.1.0; schematic view, logic and ICs in 1.2.0; LCD, several boards, serial plotter and tutorials in 1.3.0; all 3D shapes back in 1.4.0; basic PCB editor with Gerber export in 1.5.0; 37 more components, addressable LEDs and the infrared remote in 1.6.0; debugger, interrupts, I2C, SPI and digital instruments in 1.7.0; analyses, SPICE netlists, subcircuits and a configurable bill of materials in 1.8.0; 3D editor tools (drawing, measure, faces, versions, laser SVG, 3MF, block and brick views, 3D code blocks) in 1.9.0; advanced PCB (vias, pours, keep-outs, teardrops, SMD, bottom side, autorouter, 3D board, enclosure, pick-and-place, IPC-D-356) in 1.10.0; physics lab with gravity, materials, collisions, hinges with motors, springs, timeline and paths in 1.11.0, where micro:bit-type and Wi-Fi boards were evaluated and left out for lack of an emulator under an allowed licence).
- [CHANGELOG.md](CHANGELOG.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [SECURITY.md](SECURITY.md) (how to report a vulnerability).

## License

Apache License 2.0: see [LICENSE](LICENSE) and [NOTICE](NOTICE). Third-party licenses are in [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES); the manifold-3d CSG engine (Apache-2.0) is included unmodified in `vendor/manifold-3d/`.
