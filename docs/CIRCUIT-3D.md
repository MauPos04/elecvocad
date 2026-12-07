# 3D view of the circuit (Fase B)

The circuit editor has a **2D | 3D** switch (`data-testid=circuit-view-2d` / `circuit-view-3d`, shortcut **V**).
The 3D view is generated from the same `CircuitDoc` (the `circuit` key of the project file); the 2D canvas stays the
editor of record. Selection, simulation and code are kept when switching.

- Code: `src/circuit3d/` (loaded on demand with `import()`, its own chunk).
  - `layout.ts`: pure mapping, 1 grid step = 2.54 mm, Y up, document y → Z, rotation `rot` → `rotation.y = −rot`.
    Parts plugged into a breadboard sit on its top face (8.5 mm); EV-1 header sockets are at 13.1 mm.
  - `models/`: procedural models (no third-party assets): breadboard (holes as one `InstancedMesh`), EV-1
    (68.6 × 53.3 mm, USB-C and DC jack on the short edge, L/TX/RX/ON LEDs, own silkscreen with the built-in 5×7 font),
    wires (Catmull-Rom tube through the 2D bends). Parts without a detailed model yet use a footprint proxy.
  - `view.ts`: renderer, orbit camera (top / isometric / front presets, fit), render on demand, `applyFrame()`
    mirrors the 2D `paintSim` (EV-1 LED L follows D13).
- Colours: only theme tokens (`src/circuits/colors.ts`, `theme.scene`).
- Tests: `tests/unit/circuit3d.test.ts`, `e2e/circuit3d.spec.ts`.
- Parts with detailed models: EV-1, breadboard, wires, LED (glow follows the simulated brightness), resistor (colour bands from the value),
  push button (the cap sinks when pressed, in the simulation or with the pointer in 3D), potentiometer (270° knob), servo (horn follows the angle),
  9 V battery, AA holder, diode and RGB LED. The remaining parts use a footprint proxy.
- **Generar caja** («Cajas / accesorios» in the parts panel): EV-1 enclosure built with manifold-3d (`src/circuit3d/enclosure/`).
  Defaults: wall and floor 2.0 mm, clearance 0.5 mm per side, Ø5.6 × 6.0 mm posts under the board's Ø3.2 mounting holes with a Ø2.5 pilot hole for self-tapping M3 screws, openings for USB-C and the DC jack
  (+0.4 mm FDM tolerance), optional flat lid (unchecked by default; printed lip up and turned over along its long edge to close, so its windows are mirrored in the STL). Prints without supports: floor on the bed, opening up, USB-C opening with a 45° roof,
  DC jack opening up to the rim. Export: binary STL in mm, Z up, `elecvocad-<slug>-ev1-caja.stl` and, with a lid, `elecvocad-<slug>-ev1-tapa.stl`.
