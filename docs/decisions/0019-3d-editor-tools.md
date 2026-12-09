---
status: accepted
date: 2026-12-07
---

# 3D editor tools for 1.9.0: an own sketch primitive, block programs interpreted from JSON, own ZIP and 3MF, own block and brick views, place on faces as an opt-in

## Context and Problem Statement

P-409 asks for freehand drawing with extrude and revolve, measure, place on faces, quick group editing, more shapes, a local version history, SVG for laser cutting, block and brick views of its own design, 3MF export and code blocks that create 3D shapes (P-303). The rules still hold: no backend, no runtime dependency outside the licence list, nothing copied from the reference editor, and no look borrowed from any toy or game brand. The editor keeps a document of primitives (box, cylinder, ...) that scale and rotate through a transform; the file format is versioned and old projects must open unchanged. The design has to say how a drawing fits that model, how a block program runs without evaluating code, how 3MF is written, what the block and brick views are, and how the new placement behaviour reaches users without breaking the established one.

## Considered Options

* A drawing as a baked mesh (an `ImportedMesh`) versus a primitive `sketch` that keeps its points
* Points stored in world millimetres versus normalised to a unit box and sized by the transform scale
* Blockly with generated JavaScript run with `eval` or `Function` versus interpreting the saved workspace JSON directly
* A 3MF/ZIP library versus an own ZIP writer and a model XML written from the published 3MF core specification
* A block and brick view as an export (a new mesh) versus a view style of the viewport
* Place on faces on by default for new shapes versus off by default (opt-in)
* Version history in the project file versus a separate IndexedDB database

## Decision Outcome

Chosen option: **an own `sketch` primitive normalised to a unit box, block programs interpreted from the workspace JSON, an own ZIP writer and 3MF from the published specification, block and brick views as a view style of the viewport, and place on faces as an opt-in.** No dependency is added.

* **`sketch` primitive.** A drawing keeps its points (the drawing's own millimetres, normalised to a unit box) with `closed`, `smooth`, `width` and an operation (extrude or revolve with an angle of 10–360° around the drawing's left edge, end caps for partial turns). The transform scale sizes it, so it moves, scales, rotates, groups, saves and reopens like any primitive and stays editable in the inspector instead of becoming a dead mesh. Freehand strokes are simplified with Ramer–Douglas–Peucker; the curve is Catmull–Rom through the points. A dot or a straight back-and-forth has no area and is refused. The four new shapes (capsule, hex nut, arrow, cross) are ordinary primitives. Old projects open unchanged because the new types only add values.
* **Faces, measure and groups.** Place on a face puts the base centre on the picked point and stands the shape on the face (down into it). Measure snaps to triangle corners within 10 px. Quick group editing opens the group's parts in place as top-level shapes and closes them again, restoring name, colour and type and absorbing the shapes added meanwhile; the group's own rotation is folded into its parts, which keeps the screen unchanged and avoids a group transform that the parts no longer follow. This is a simplification and is documented.
* **Place on faces is opt-in.** The command «Poner sobre una cara» (O) always works. The status-bar checkbox «Sobre caras» that makes new shapes land on the face under the cursor is off by default and remembered per browser. Placing a new shape on the base plane is the behaviour users and the earlier acceptance rows rely on (F1-US-01.2, 01.4); turning the new behaviour on by default would silently change it, which the rules forbid.
* **Block programs are data, not code.** The dialog uses Blockly (already a dependency, Apache-2.0, loaded on demand) with own blocks «add shape … at x y z, size, turn» and «note». The saved workspace JSON is walked by an own interpreter (`src/core/blocks3d.ts`) that knows a fixed set of blocks (shapes, repeat, count with, arithmetic, single-argument math, trigonometry in degrees, round, modulo, variables); an unknown block is reported, never run. No code is generated, `eval` and `Function` are not used, and the production CSP (no `unsafe-eval`) is kept. Limits: 500 shapes and 200 000 steps stop an endless loop. The output is a group «Bloques» that each run replaces as one undo step; the program is stored in the project under `blocks3d`, an optional key, so old projects open unchanged. There are no «if» or logic blocks and no text or drawing shapes from blocks in this release.
* **Own ZIP and 3MF.** `src/core/zip.ts` writes a ZIP with stored (uncompressed) entries, CRC-32 and fixed dates, so the same project gives the same bytes. `src/core/threemf.ts` writes the content types, the relationship and the model XML from the published 3MF core specification (3MF Consortium): one mesh object per part with its colour in `basematerials`, in millimetres. Not included: compression, textures, print settings and several build plates. The unit test reads the archive back (content types, relationship, one object and one item per part, welded vertices and triangles, colour, same bytes on a second export) and the CRC-32 against the standard check value. A library was not needed for this subset.
* **Laser SVG.** The outline is the top silhouette (already used by the SVG export) or a manifold `slice` at a height; parts are laid out in a row with a gap or kept in place; red hairline of 0.01 mm and no fill, in real millimetres. Not included: kerf compensation, an engrave layer, nesting and rotation optimisation.
* **Block and brick views are a view style.** The viewport draws voxels (cell about the longest side divided by 24, at least 1 mm, 0.5 mm steps, at most 96 cells per axis) or bricks (runs of at most three cells, each layer turned 90°, staggered joints, rounded edges, no studs) in place of the smooth meshes. The shapes stay in the document and stay selectable; nothing is exported from the view. The design is the project's own and borrows nothing from the look of any toy or game brand, as P-409 requires.
* **Version history.** A separate IndexedDB database `elecvocad-versions`, not the project file, so the file stays small and the history does not travel with a shared file. An automatic snapshot at most every 5 minutes, manual snapshots with a name, identical content stored once, 30 per project (automatic ones dropped first), over 8 MB refused. Restoring is one undo step. Nothing leaves the browser.
* **Licences.** Everything is own code written from the geometry and the published formats; no third-party models, assets or libraries are added.

### Consequences

* Good, because a drawing stays an editable primitive that scales, rotates, groups and saves like the others, and old projects open unchanged (new types and the optional `blocks3d` key only add values).
* Good, because a block program cannot run arbitrary code: the interpreter knows a closed set of blocks and has hard limits, which also keeps the CSP without `unsafe-eval`.
* Good, because 3MF is reproducible (fixed dates, stored entries) and needs no dependency; measured in Node on the workbench example: 3MF export 7.1 ms (150 KB), block view plus bricks 5.3 ms, laser outline of six parts 12.6 ms, a slice 2.7 ms, the starter block program 0.022 ms per run.
* Good, because the established placement does not change unless the user turns «Sobre caras» on.
* Bad, because the group's own rotation is folded into its parts when a group is opened, so a rotated group comes back as parts that each carry the rotation.
* Bad, because the block language has no «if» and the laser file has no kerf compensation, so some jobs still need another tool; the 3MF has no compression, so files are larger than a slicer's own.
* Neutral, because the block and brick views are a view only; a user who wants bricks as geometry has to build them.
