---
status: accepted
date: 2026-12-07
---

# Physics lab for 1.11.0: Rapier loaded on demand, a recorded run replayed in the 3D view; P-305 changed only for physics

## Context and Problem Statement

P-411 asks for a physics lab in the browser (gravity, materials, collisions, joints, motors, timeline, paths) with a permissively licensed engine. ROADMAP P-305 had dropped "accounts, cloud, classrooms, galleries, physics simulation" until a later explicit decision. The rules still hold: no backend, runtime dependencies only under the allowed licences, a production CSP without `'unsafe-eval'`, old projects open unchanged, and the 3D editor keeps millimetres with Z up. The design has to say which engine, how editor shapes become bodies, how a run is shown and kept, and how it reaches the project file.

## Considered Options

* Engine: an own solver; cannon-es (MIT, JavaScript); Ammo.js (zlib, Bullet compiled with Emscripten, needs `'unsafe-eval'` in some builds); Rapier (`@dimforge/rapier3d-compat`, Apache-2.0, WebAssembly)
* Live simulation in the view versus a recorded run replayed on a timeline
* Bodies with the object's rotation versus identity orientation with the rotation baked into the colliders
* Moving bodies as exact triangles, as convex decomposition or as convex hulls

## Decision Outcome

Chosen option: **Rapier 0.21 (Apache-2.0), loaded on the first run, a recorded run replayed on a timeline, bodies that start with the identity orientation, convex hulls for moving shapes and exact triangles for fixed ones.** P-305 changes only for physics; accounts, cloud, classrooms and galleries stay dropped.

* **Engine.** Rapier has the joints the lab needs (revolute with a velocity motor and a maximum force, fixed, spring), continuous collision detection, convex hulls and triangle meshes, and is deterministic on one platform. The `-compat` build carries its WebAssembly inside the JavaScript, so it needs no extra request and only `'wasm-unsafe-eval'`, which the production CSP already allows for the CSG engine. It is about 4.3 MB (1.7 MB gzip) and is a separate chunk loaded only when the user presses «Simular». cannon-es was the fallback: smaller and MIT, but its triangle-mesh collisions are limited and it has no motor torque limit. An own solver would not reach the same robustness in one release.
* **Units.** The world is in millimetres, grams and seconds; `lengthUnit` is 100 so Rapier's tolerances suit parts of a few centimetres. Gravity m/s², torque N·m, stiffness N/m and damping N·s/m are converted at the boundary.
* **Bodies.** Every shape that takes part becomes a body at its object's position with the identity orientation; its colliders carry the object's rotated and scaled geometry. A hinge axis given as a world axis is then the same local axis on both bodies, and the object's matrix at any frame is T(p) · R(q) · T(−origin) · start. Moving shapes collide as convex hulls (one per visible solid piece of a group; at most 1500 points each); fixed shapes as their exact triangles. Holes and hidden shapes take no part. Concave moving bodies (a torus, a cup) therefore act as their hull; this is stated in the panel.
* **Materials.** Five generic materials with density, friction and restitution; Rapier averages the coefficients of two surfaces. Values are typical, not from a supplier.
* **Recorded run.** The run is computed at 120 Hz and recorded at 60 frames per second (position, orientation, velocity per body), up to 20 s and 80 bodies, with a 15 s wall-clock limit. The view replays it by moving the object nodes (`Viewport.setPosePreview`) without changing the document, so undo, autosave and export are untouched; «Aplicar este instante» is the only way back into the document and is one undo step that keeps the design scale exactly. Paths and joints are drawn in the viewport overlay. A design change makes the recording stale.
* **Project file.** An optional `physics` section (settings, bodies by object id, joints), validated on open. Project sections read before their workspace registers (the autosave is restored before the workspaces are built) are now delivered on registration, which also fixes the loss of the 1.9.0 `blocks3d` section on reload.
* **Licences.** Rapier is Apache-2.0 with no runtime dependencies; its licence is listed in `THIRD_PARTY_LICENSES`. The lab, the example and the materials are own work.

### Consequences

* Good, because the lab runs fully in the browser, is deterministic and fast (the example: 5 s in 93 ms in Node), and checked against textbook results (free fall, restitution, pendulum and spring periods, α = τ / I).
* Good, because replaying a recording keeps the document clean and makes the timeline, paths and CSV exact for every frame.
* Bad, because the engine chunk is large (1.7 MB gzip), paid only by users who run a simulation.
* Bad, because concave moving shapes collide as their hull and there are no soft bodies, rolling resistance, joint limits or slider joints (P-311).
* Neutral, because joint points are world points at the start: moving a shape after adding a joint needs the point to be edited.
