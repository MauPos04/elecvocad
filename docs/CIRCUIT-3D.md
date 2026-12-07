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
- Roadmap: B2 LED glow and resistor bands, B3 button/pot/servo/batteries, B4 EV-1 enclosure STL.
