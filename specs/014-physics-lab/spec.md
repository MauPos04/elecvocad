# Physics lab: gravity, materials, collisions, joints, motors, timeline, paths and data — specification

**Feature:** 014-physics-lab  
**Release:** 1.11.0 (ROADMAP P-411; changes P-305 only for physics)  
**Detailed criteria:** [docs/ACCEPTANCE.md](../../docs/ACCEPTANCE.md) rows F1-US-59.x … F1-US-65.1.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decisions:** [ADR 0021](../../docs/decisions/0021-physics-lab.md) (engine and model), [ADR 0022](../../docs/decisions/0022-board-evaluation.md) (micro:bit-type and Wi-Fi boards).

## Why

Learners who build a mechanism in the 3D editor want to see whether it works: does the ball roll off the ramp, how long does a pendulum take, does the motor turn the wheel, where does the block land. Until now P-305 dropped physics with accounts and the cloud. A physics engine under an allowed licence that runs in the browser (Rapier, Apache-2.0) makes a lab possible without a server; this release adds it to the 3D editor and leaves the rest of P-305 dropped.

## In scope

### The lab (F1-US-59)

- Toolbar button «Laboratorio de física» opens a panel over the 3D view (not modal: shapes can still be selected).
- **Settings:** gravity in m/s² (0–50, default 9.81, pointing down −Z), duration (0.5–20 s, default 5), a fixed floor at Z = 0 and its material.
- **Per shape:** role («Se mueve» dynamic by default, «Fija» fixed, «Sin física»), material (wood, plastic, metal, rubber, ice: generic density, friction and restitution), initial velocity in mm/s, «Dibujar su trayectoria». The panel shows the approximate mass (volume × density). Holes and hidden shapes take no part.

### Collisions (F1-US-60)

Moving shapes collide as their convex hull (one hull per visible solid piece of a group); fixed shapes as their exact triangles. Bodies joined by a joint do not collide with each other. Continuous collision detection keeps small fast bodies from tunnelling.

### Joints (F1-US-61)

Created from the selection: one shape joins the world, two shapes join each other. **Hinge** (point and world axis X/Y/Z), **fixed joint** (keeps the relative pose), **spring** (two end points, stiffness N/m, damping N·s/m, rest length mm). Points and parameters are editable; joints can be removed. A joint whose shape no longer takes part is skipped and reported.

### Motors (F1-US-62)

A hinge can carry a motor: target speed in rpm (positive = counter-clockwise around +axis) and maximum torque in N·m; a weak motor accelerates as α = τ / I.

### Timeline, paths, apply and data (F1-US-63)

- «Simular» records the run at 60 frames per second (engine at 120 Hz). Play, pause and a slider scrub it; the view shows the shapes where the recording has them without changing the document; «Volver al diseño» returns them.
- Paths of the marked bodies up to the shown moment; joints drawn where they are.
- «Aplicar este instante» moves the moving shapes to that moment as one undo step (scale kept exactly).
- «Datos (.csv)»: one row per frame and body: time, centre (mm), velocity (mm/s), speed.
- The run is deterministic; a run that takes more than 15 s of wall clock is cut and says so. A design change makes the recording stale.

### Saved with the project (F1-US-64)

Optional project section `physics` (settings, per-shape bodies, joints), validated on open; projects without it open with the defaults. Sections read before their workspace registers (the autosave restored at start-up) are delivered when it registers; this also fixes the loss of `blocks3d` (1.9.0) on reload.

### Example (F1-US-65)

«Cargar ejemplo»: a ramp with three balls (rubber, metal, wood) against a stop, a pendulum, a turntable on a motor with a block, and a weight on a spring; 11 shapes, 7 moving bodies.

### Boards (evaluation only, ADR 0022)

A micro:bit-type board and a Wi-Fi board were evaluated and are **not delivered**: no emulator under an allowed licence exists for their chips (see the ADR and ROADMAP P-309, P-310).

## Out of scope (ROADMAP P-311)

Soft bodies, rolling resistance, concave moving bodies (convex decomposition), joint limits and slider joints, forces applied during the run, runs longer than 20 s, linking the circuit simulation to the lab (a circuit motor turning a 3D hinge).

## Non-functional

- Rapier is loaded on the first run (separate chunk, 4.3 MB, 1.7 MB gzip); it needs only `'wasm-unsafe-eval'`, already in the production CSP.
- Measured in Node: engine load 67 ms; the example, 5 s simulated in 93 ms (209 ms the first time), 20 s in 173 ms.
- Colours from `src/theme/` (`PHYS_COLORS`); ES/EN texts complete.
