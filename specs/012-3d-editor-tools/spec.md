# 3D editor tools: drawing, measure, faces, group editing, versions, laser SVG, 3MF, block and brick views and code blocks — specification

**Feature:** 012-3d-editor-tools  
**Release:** 1.9.0 (ROADMAP P-409, also P-303)  
**Detailed criteria:** [docs/ACCEPTANCE.md](../../docs/ACCEPTANCE.md) rows F1-US-50.x … F1-US-58.x.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decision:** [ADR 0019](../../docs/decisions/0019-3d-editor-tools.md).

## Why

The 3D editor serves the circuits: enclosures, mounts and parts made from a box, a cylinder, text and holes. Real enclosures need more than primitives: an outline drawn by hand (a logo, a bracket, a vase), a way to read a distance, a way to rest one shape on another's face, a way to open a group without losing it, and a safety net for a long editing session. Makers also cut parts on a laser cutter and print them from a slicer that reads 3MF, and learners like to see a model as blocks and to build one with code. This release adds those tools without a server, without a new dependency and without changing how old projects open.

## In scope

### Drawing (F1-US-50)

- **Draw menu / P key.** Three modes on the active workplane: freehand (drag), straight lines (click points; click the first point or double-click or Enter to finish) and a smooth curve (Catmull–Rom through the points). Esc cancels. Freehand strokes are simplified (Ramer–Douglas–Peucker).
- **Outline or line.** A closed outline (three or more points) or an open line, which gets a width (0.2 to 100 mm). A dot or a straight back-and-forth has no area and is refused with a message.
- **Primitive `sketch`.** The points are kept in the drawing's own millimetres, normalised to a unit box and sized by the scale, so the shape scales and rotates like any other. It lies on the plane where it was drawn (also a tilted one) and survives save and open.
- **Inspector.** Operation extrude (height) or revolve around the drawing's left edge (angle 10–360°, end caps for partial turns); a smooth checkbox; the line width.

### More shapes (F1-US-51)

Capsule (round ends stay round when stretched), hex nut (hole ratio), arrow (arm and shaft widths) and cross; the catalogue has 20 basic shapes. The 3D example «Mesa de taller» / Workbench uses the four new shapes and a vase drawing revolved around its edge.

### Place on faces and measure (F1-US-52)

- **«Poner sobre una cara» / Put on a face (O).** The selection moves onto a clicked face: the base centre goes to the picked point and the shape stands on the face (down into the face).
- **«Sobre caras» / On faces** (status bar, remembered in the browser): new shapes land on the face under the cursor. It is **off by default** (ADR 0019) so the placement that users know does not change.
- **Measure (K).** Two clicks on faces (snapping to triangle corners within 10 px) or on the plane; a label shows the distance and ΔX ΔY ΔZ. Esc removes it.

### Quick group editing (F1-US-53)

Double-click a group, press E or use the button. The parts become top-level in place and a bar says «Editando el grupo "name" · Terminar» (English: Editing the group "name" · Done). Shapes added meanwhile join the group when you finish; the group's name, colour and type are restored. The group's own rotation is folded into its parts (the shapes look the same on screen).

### Local version history (F1-US-54)

IndexedDB database `elecvocad-versions`. An automatic snapshot at most every 5 minutes while editing; a manual snapshot with an optional name; identical content is not stored twice; at most 30 per project (automatic ones pruned first); a snapshot over 8 MB is refused. The list shows newest first. Restoring is one undo step. The list survives a reload. Nothing leaves the browser.

### SVG for laser cutting (F1-US-55)

Export menu → «SVG para corte láser…». The outline is the top silhouette or a slice at a height (manifold `slice`); the parts are laid out in a row with a gap or kept where they are. Red hairline of 0.01 mm (cut), no fill, real millimetres. A preview shows the paths before download.

### Block and brick views (F1-US-56)

Buttons in the view toolbar. **Blocks:** solids shown as voxels (automatic cell ≈ longest side / 24, at least 1 mm, in 0.5 mm steps, at most 96 cells per axis). **Bricks:** runs of at most three cells, each layer turned 90°, staggered joints, rounded edges, no studs. The design is the project's own and does not follow the look of any toy or game brand. It is a view only: shapes stay selectable and editable, and the views are not exported.

### 3MF export (F1-US-57)

Export menu → «3MF (impresión 3D)». Own ZIP writer (stored entries, CRC-32, fixed dates, so the bytes are reproducible) and a model XML written from the published 3MF core specification (3MF Consortium). One mesh object per part with its colour in `basematerials`; millimetres.

### 3D code blocks (F1-US-58, P-303)

Button «Bloques 3D» opens a dialog with Blockly (already a dependency, Apache-2.0, loaded on demand). Own blocks: «add shape … at x y z, size, turn» (shape, hole, colour) and «note». Standard blocks: repeat, count with, arithmetic, single-argument math, trigonometry in degrees, round, modulo and variables. The saved workspace JSON is interpreted directly (`src/core/blocks3d.ts`); no code is generated or evaluated. Limits: 500 shapes and 200 000 steps. The output is a group «Bloques» / Blocks that each run replaces (one undo step). The program is saved in the project file under `blocks3d`; projects without it open as before.

## Acceptance

- **F1-US-50** (drawing). A closed square drawing SHALL extrude to a closed solid with the drawn size and the chosen height; an open line SHALL get a width and become a closed strip, and a dot or a straight back-and-forth SHALL be refused; revolving a rectangle drawn beside the left edge SHALL give a tube, a half turn half the volume with end caps; curves SHALL pass through the drawn points and freehand strokes SHALL be simplified; a drawing on a tilted workplane SHALL stand on that plane, survive save and open and refuse bad points.
- **F1-US-51** (shapes). Capsule, nut, arrow and cross SHALL be closed solids that fill their size; the capsule SHALL keep round ends when stretched; the catalogue SHALL show them.
- **F1-US-52** (faces and measure). A shape put on a side face SHALL lie on it with its base centre at the picked point; a measurement SHALL give the straight distance and the distance along each axis.
- **F1-US-53** (group editing). Opening a group SHALL free its parts in place; closing it SHALL bring back name, type and colour, with the shapes added meanwhile.
- **F1-US-54** (versions). Snapshots SHALL be listed newest first, identical content SHALL not be stored twice and automatic ones SHALL wait 5 minutes; at most 30 SHALL be kept per project (automatic first dropped) and huge projects SHALL be refused; restoring SHALL be one undo step and survive a reload.
- **F1-US-55** (laser). Parts SHALL be laid out in a row with a gap as red hairlines without fill, in real mm; the outline SHALL be the top projection or a slice (a cone SHALL give a smaller circle higher up).
- **F1-US-56** (views). A 20 mm cube in 5 mm blocks SHALL be 4 × 4 × 4 full cells and a sphere SHALL fill about π/6 of its box; bricks SHALL cover every block exactly once, at most three cells long, each layer turned 90° and joints staggered.
- **F1-US-57** (3MF). The export SHALL be a valid zip with content types, a relationship and one closed mesh object per part with its colour.
- **F1-US-58** (code blocks). The starter program SHALL add a plate and five cylinders growing 5 mm each; repeat, variables, arithmetic, trigonometry and holes SHALL work; the limits on shapes and steps SHALL stop the program and unknown blocks SHALL be reported; a second run SHALL replace the group and the program SHALL be saved with the project.

## Not done (left out on purpose)

- **STEP export.** Still pending; it is evaluated together with P-410.
- **Laser:** kerf compensation, an engrave layer, nesting and rotation optimisation.
- **3MF:** compression, textures, print settings, several build plates.
- **Code blocks:** «if» and logic blocks, text or drawing shapes created from blocks.
- **Block and brick views as an export** (they are a view only).

## Simplifications

- Quick group editing folds the group's own rotation into its parts, so a group that was rotated comes back with the rotation in each part (the shape on screen is unchanged).
- Place on faces is off by default for new shapes; the command «Poner sobre una cara» always works (ADR 0019).
- A version snapshot is the project JSON; over 8 MB it is refused, and snapshots live only in this browser.
- The brick view is a plain stack of rounded bricks, not a model of any real building set.
