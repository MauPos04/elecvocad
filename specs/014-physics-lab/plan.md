# Physics lab — plan

Decision records: [ADR 0021](../../docs/decisions/0021-physics-lab.md), [ADR 0022](../../docs/decisions/0022-board-evaluation.md).

## Modules

| Module | Role |
|---|---|
| `src/core/physics.ts` | Data saved with the project (settings, bodies, joints), generic materials, limits, validation, unit conversions (mm, g, s), the recording format, pose matrices, centres, paths, the CSV, volume and mass. No engine. |
| `src/core/physics-sim.ts` | Loads Rapier on demand and runs a scene: `lengthUnit` 100, 120 Hz steps recorded at 60 fps, bodies at their object's position with the identity orientation and the rotated, scaled geometry as colliders (convex hulls or exact triangles), joints (revolute with motor, fixed, spring), notes. |
| `src/core/physics-example.ts` | The example scene and its physics. |
| `src/ui/physics-lab.ts` | The panel, the project section, playback through `Viewport.setPosePreview`, paths and joints in the viewport overlay, apply as one undo step, CSV download. |
| `src/ui/i18n111.ts`, `icons.ts`, `app.ts`, `viewport.ts`, `styles/main.css` | ES/EN texts, the toolbar button, pose preview, panel styles. |
| `src/core/serialize.ts` | Sections read before their extension registers are delivered on registration. |
| `src/theme/tokens.ts` | `PHYS_COLORS`. |

## Tests

- `tests/unit/physics111.test.ts` (25 tests): F1-US-59 (free fall, gravity, restitution, friction, mass), F1-US-60 (ramp, momentum, groups, roles), F1-US-61 (pendulum period, spring period, fixed joint, skipped joint), F1-US-62 (motor speed and direction, torque limit), F1-US-63 (frames, paths, apply, CSV, determinism, time limit), F1-US-64 (validation, round trip, late registration, limits), F1-US-65 (example).
- `e2e/physics111.spec.ts` (4 tests): the example with the timeline (light), a shape with a motor hinge (night), apply and undo with the CSV, saved and reloaded (English).
