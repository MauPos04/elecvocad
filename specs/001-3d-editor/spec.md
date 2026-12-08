# 3D editor — specification

**Feature:** 001-3d-editor  
**Status:** Shipped in 1.0 on `main`. Remaining gaps are listed in `tasks.md` and [docs/ACCEPTANCE.md](../../docs/ACCEPTANCE.md).  
**Source of detailed criteria:** `docs/ACCEPTANCE.md` (152 items: 129 met, 18 partial, 5 not met, as reviewed for 1.0).

## Role since the circuits refocus

3D serves the circuits: enclosures for the board (box + cylinder holes + text, exported to STL). Since 1.4.0 the catalogue offers all sixteen shapes again, with box and cylinder first, and five 3D examples ([specs/007-3d-shapes](../007-3d-shapes/spec.md), ADR 0014). Phase B adds a 3D view of the circuit itself and a "Generate case" button for the EV-1 (see `specs/002-circuits/spec.md` and ROADMAP P-111, P-112).

## Why

Beginners, classrooms, and makers need a 3D editor that runs in the browser with no account: place simple solids, turn some into holes, group them, and export a printable mesh.

## In scope (1.0)

- Closed primitives in the engine (16, including a parametric gear). The circuits refocus reduced the catalogue to box, cylinder and text; **1.4.0 brings all sixteen back** (box and cylinder first). Default new solid is 20×20×20 mm, sitting on Z = 0.
- Workplane with a configurable grid (free, or 0.1–10 mm), plane size 10–1000 mm, millimetres or inches (internal unit remains mm). Alternate workplane on a face (W) and an explicit return to the base plane.
- Select, move, rotate, scale (gizmos, arrows, inspector). Dragging a shape body moves it on the workplane with grid snap; Alt+drag copies.
- Solid / hole, group (union with hole subtraction, unfused array, intersection) and ungroup, using robust CSG.
- Align, mirror, duplicate-and-repeat (linear and circular), copy/cut/paste, drop to plane, lock, hide, transparency, color, point-anchored notes (N).
- Undo/redo (200 steps).
- Local projects: autosave, an IndexedDB library, and `.elecvocad.json` files.
- Import STL (binary/ASCII), OBJ, and extruded SVG (with units). Export STL, OBJ, glTF (`.glb`), and top-view SVG. Hidden objects and holes are not exported; solids fuse to one watertight mesh.
- Spanish default UI, optional English. Keyboard shortcuts as in the README.

## Out of scope (1.0)

Accounts, classrooms, cloud, sharing and galleries, comments, AR, real-time collaboration, community shape libraries, "bricks" units, Sim Lab-style physics, and 3D-shape codeblocks (a later phase). Cruise-to-face (F1-US-28) is a Could and is not implemented. A dedicated touch mode is deferred to 1.1.

## Business rules

- No account and no network requirement.
- Holes are not exported; export merges visible solids into one part.
- Imported meshes cannot be ungrouped into constructive features.
- The model stays in millimetres internally.

## Notes on open criteria

Treat `docs/ACCEPTANCE.md` as the evidence table. Known "not met" items include an Alt-scale-from-opposite-handle mode (Alt is used for copy), paste that follows the active workplane rather than world coordinates, per-face colors after grouping, CSG on a worker thread, and cruise. Several camera, performance, and accessibility items are only partial. Do not mark them met without a new test and a table update.
