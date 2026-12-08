# 3D editor tools — plan

Decision record: [ADR 0019](../../docs/decisions/0019-3d-editor-tools.md).

## Modules

| Module | Role |
|---|---|
| `src/core/sketch.ts` | Points of a drawing (normalised to a unit box), `simplify` (Ramer–Douglas–Peucker), Catmull–Rom curve, outline or line with width, extrude and revolve (angle 10–360°, end caps), validation of bad points. |
| `src/core/geometry.ts`, `types.ts`, `serialize.ts`, `ops.ts`, `csg.ts` | The new primitive types `sketch`, `capsule`, `nut`, `arrow` and `cross`; the optional `blocks3d` field of the project file (old projects open unchanged); `csg.ts` gains `sliceOutline` (the manifold `slice` used by the laser export). |
| `src/core/tools3d.ts` | Place on faces (`placeOnFace`: base centre on the picked point, down into the face), `measure` (distance and ΔX ΔY ΔZ), `addSketch` and the group editing helpers `openGroup` and `closeGroup` (folding the group's rotation into its parts). |
| `src/core/versions.ts` | IndexedDB `elecvocad-versions`: automatic and manual snapshots, 5 minutes between automatic ones, identical content not stored twice, 30 per project (automatic pruned first), 8 MB limit, a store that takes a clock so tests can set the time. |
| `src/core/laser.ts` | Laser SVG: silhouette or slice, layout in a row with a gap or in place, red hairline 0.01 mm, no fill, mm. |
| `src/core/voxel.ts` | Voxelisation (cell size ≈ longest side / 24, 0.5 mm steps, at most 96 cells per axis) and bricks (runs of at most three cells, layers turned 90°, staggered joints). |
| `src/core/zip.ts`, `threemf.ts` | Own ZIP writer (stored, CRC-32, fixed dates) and the 3MF model XML from the published core specification (one object per part, `basematerials`, mm). |
| `src/core/blocks3d.ts` | Interpreter of the saved Blockly workspace JSON: shapes, loops, math, variables, limits (500 shapes, 200 000 steps), errors for unknown blocks; no code generated or evaluated. |
| `src/core/examples3d.ts` | New example `workbench` (box, nut, capsule, arrow, cross and a revolved vase drawing). |
| `src/ui/tools19.ts` | The drawing, measure and place-on-face tools: pointer handling, hints, corner snapping within 10 px. |
| `src/ui/editor19.ts` | Draw menu, measure label, group editing bar, versions dialog, laser dialog with preview, 3MF download, block and brick view buttons, «Sobre caras» checkbox, inspector section of a drawing. |
| `src/ui/blocks3d-editor.ts` | The «Bloques 3D» dialog: Blockly loaded on demand, own blocks and toolbox, run and save. |
| `src/ui/viewport.ts`, `app.ts`, `i18n19.ts`, `i18n.ts`, `icons.ts`, `catalog-state.ts` | Face picking and tool hooks in the viewport, shortcuts (P, O, K, E), voxel and brick meshes as a view style, ES/EN texts, 20 catalogue shapes. |
| `src/theme/tokens.ts`, `themes.ts` | `LASER_COLORS`, `BLOCK3D_COLORS` and theme colours for the new shapes; no colour literals elsewhere. |

## Tests

- `tests/unit/editor19.test.ts` — F1-US-50.1–50.5 (extrude, open line, revolve, curves and simplification, tilted plane and save), F1-US-51.1 (new shapes), F1-US-52.1–52.2 (place on a face, measure), F1-US-53.1 (group editing), F1-US-54.1–54.2 (versions), F1-US-55.1–55.2 (laser), F1-US-56.1–56.2 (voxels and bricks), F1-US-57.1 (3MF), F1-US-58.1–58.2 (block programs).
- `e2e/editor19.spec.ts` (7 tests) — F1-US-50 (freehand and straight-line drawings, revolve in the inspector, light and night), F1-US-51/52 (catalogue, put on a face, new shapes on faces, measure), F1-US-53, F1-US-54 (save, change, restore, reload), F1-US-55/57 (laser SVG and 3MF downloads), F1-US-56 (block and brick views, light and night), F1-US-58 (starter program, second run replaces, saved with the project).
- Measured in Node (unit-test environment, workbench example): block view plus bricks 5.3 ms, 3MF 7.1 ms (150 KB), laser outline of six parts 12.6 ms, a slice 2.7 ms, starter block program 0.022 ms per run.
