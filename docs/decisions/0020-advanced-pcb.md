---
status: accepted
date: 2026-12-07
---

# Advanced PCB for 1.10.0: optional board fields, raster connectivity for pours, an own grid router, generic 3D bodies, own fabrication writers, STEP left out

## Context and Problem Statement

P-410 asks for a basic autorouter, copper pours, vias, rule areas, teardrops, a 3D board view, an enclosure from the outline, pick-and-place and IPC-D-356 files, an evaluation of STEP, and the SMD footprints and bottom-side parts left out of 1.5.0 (ADR 0015). The rules still hold: no backend, runtime dependencies only under the allowed licences, no footprint or 3D model libraries copied, no manufacturer models, and old projects must open unchanged. The design has to say how the new items fit the board document, how a pour takes part in the connectivity and the DRC, how routing works without a dependency, what the 3D parts look like, how the fabrication files are written and what happens with STEP.

## Considered Options

* New board document version versus optional fields on the 1.5.0 document
* Pours as exact polygon booleans (an external clipping library or the manifold engine in 2D) versus a rectangle clipped to the board plus knock-outs, with connectivity read from a raster
* An existing autorouter (FreeRouting, Java, GPL-3.0; or a JavaScript port) versus an own grid A* router
* Manufacturer or library 3D models (STEP or VRML from footprint libraries) versus generic own bodies sized from the footprint
* A STEP writer: OpenCascade.js (LGPL-2.1) versus a hand-written AP214 writer versus not delivering STEP
* SMD as new part types versus a «mount» property of the existing parts

## Decision Outcome

Chosen option: **optional fields on the existing board document, rectangular pours clipped to the board with knock-outs and a raster for connectivity, an own grid A* router, generic own 3D bodies, a «mount» property, own pick-and-place and IPC-D-356 writers, and no STEP export.** No dependency is added.

* **Document.** `PcbDoc` gains optional `vias`, `pours`, `keepouts`, `teardrops` and `mountHoles`, and a placement gains an optional `side`. A 1.9.0 board has none of them and opens, builds and saves unchanged; malformed values are rejected by `validatePcb`. A pour stores its net as an anchor (part key and pin), not as a net number, so it keeps its net when the circuit is edited.
* **Vias.** Plated, 0.9 mm pad and 0.45 mm drill by default; in the connectivity (union-find) they join the two layers. Tented in Gerber; in the PTH drill file.
* **Pours.** A rectangle on one layer, clipped to the board minus the edge clearance (Sutherland–Hodgman). Copper of other nets is knocked out with the larger of the rule clearance and 0.4 mm. In Gerber the pour is a region in dark polarity, the knock-outs in clear polarity and then pads, tracks, vias and teardrops in dark polarity again, which every Gerber reader supports. For the connectivity and the DRC, the pour minus its knock-outs is rasterised (cell at least 0.1 mm, about 200 000 cells at most) and labelled with 4-neighbour connected components; a component that touches a pad of the net joins it, one that does not is an island. Thermal reliefs and island removal are left out (P-308).
* **Keep-outs.** A rectangle with the layers and the kinds of copper it forbids. The DRC reports tracks, vias and pours that enter it; the router treats it as a hard obstacle.
* **Teardrops and mounting holes.** Teardrops are computed from the board (a trapezoid from the track to the pad or via), never stored, so they follow every edit. Mounting holes are four non-plated M3 holes, 4 mm in from the corners, in their own NPTH drill file.
* **Router.** `autoroute.ts` is written from scratch: per-layer grids (0.635 mm) where each cell is free, a hard obstacle or owned by a net; obstacles grown by the clearance plus half the track width; A* over cell, layer and one of nine heading states with a bend penalty, a via cost and diagonals only when both orthogonal neighbours are free; shortest connections first; a time limit (4 s). Pours are not obstacles (they are knocked out afterwards). The result is one undo step. It has no rip-up and retry and no push-and-shove: what it cannot route stays in the ratsnest. FreeRouting was not used: it is GPL-3.0 and Java.
* **SMD and packages.** A `mount` property (`tht`, `0805`, `1206`, `sod123`, `dip`, `dip600`, `soic`) chooses the footprint only; the electrical model does not change. TO-126 and SOT-23 join the transistor packages with generic limits. Footprints are drawn from generic nominal measurements (pitch, pad size, row spacing), not copied from any library. A part on the bottom side is mirrored (x → −x before the rotation) and its SMD pads, paste and silkscreen go to the bottom layers.
* **3D board.** The substrate is the outline extruded 1.6 mm with every hole cut; both faces are textures painted from mask, copper and silkscreen; each footprint has a generic body (box, cylinder, axial or dome) sized from the footprint and the variant. The view (own renderer, orbit camera) is loaded on demand and renders only on change. Bodies are not manufacturer models.
* **Enclosure.** Built with the CSG of the 3D editor from the outline and the tallest body on each side: walls, posts under the mounting holes with pilot holes, the board lifted above bottom parts, a slot for the J1 header on the nearest wall and an optional lid with a lip. Exported as STL with the frame and print rules of the EV-1 box.
* **Fabrication files.** Pick-and-place is a CSV with the centre from the bottom-left corner of the board. IPC-D-356 is written from the published record layout: fixed 80-column records, metric units, records 317 and 327 per pad, vias as test points, `999` at the end. Paste layers and a bottom silkscreen are added to the Gerber ZIP only when needed.
* **STEP.** Not delivered. OpenCascade.js, the only browser STEP kernel found, is LGPL-2.1, which the licence policy does not allow in the bundle. A hand-written AP214 writer is possible, but with no independent reader under an allowed licence the output could not be verified, and an unverified mechanical file is worse than none. The board is seen in the 3D view and the enclosure is exported as STL. Recorded as P-307.
* **Licences.** All own code written from geometry, published algorithms (A*, Sutherland–Hodgman, union-find, connected-component labelling) and published file formats; no third-party footprints, models or libraries.

### Consequences

* Good, because boards saved before 1.10.0 open unchanged and every new item is undoable, saved with the project and covered by the DRC.
* Good, because the router needs no dependency and is fast on the examples (12–72 ms on 80 × 60 mm boards in Node), and it never breaks the rules it checks.
* Good, because the Gerber regions and polarity are plain RS-274X that every reader supports, and the extra files appear only when the board needs them.
* Bad, because the router has no rip-up: a dense board can leave connections (the 595 example leaves one).
* Bad, because pours have no thermal reliefs and their islands are reported, not removed; pours and keep-outs are rectangles.
* Bad, because there is no STEP export, so a mechanical CAD user has to rebuild the board from the STL or the outline.
* Neutral, because the circuit (breadboard) 3D view still shows TO-92 bodies for TO-126 and SOT-23 and no SMD parts; only the PCB 3D view has a body per package (P-308).
* Neutral, because pick-and-place and IPC-D-356 are checked only by our own tests; no board house, assembler or test house has verified them.
