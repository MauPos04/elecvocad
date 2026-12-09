# Advanced PCB: vias, copper pours, keep-outs, teardrops, mounting holes, SMD, bottom side, autorouter, 3D board, enclosure and fabrication files — specification

**Feature:** 013-pcb-advanced  
**Release:** 1.10.0 (ROADMAP P-410; also the TO-126 and wide DIP leftovers of P-406)  
**Detailed criteria:** [docs/ACCEPTANCE-PHASE2.md](../../docs/ACCEPTANCE-PHASE2.md) rows F2-US-44.x … F2-US-51.x.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decision:** [ADR 0020](../../docs/decisions/0020-advanced-pcb.md).

## Why

The 1.5.0 PCB view lays out a through-hole board with tracks on two layers and exports Gerber and drill files. A board that someone would actually order needs more: vias to change layers, a ground plane, areas where copper must not go, stronger joints at the pads, holes to screw it into a box, the small surface-mount parts that real kits use, parts on the underside, a way to route what is left without drawing every track, a look at the finished board, a box to put it in, and the files an assembler or a tester asks for. This release adds those tools with own code, without a server, without a new dependency and without changing how old boards open.

## In scope

### Vias (F2-US-44)

- **Tool «Vía» (V).** A click puts a plated via on the grid (pad 0.9 mm, drill 0.45 mm by default). While routing a track, **L** (change layer) ends the track with a via and continues on the other layer.
- The via joins the two copper layers in the connectivity; a via that touches nothing is reported as loose and a via touching another net as a short.
- Gerber: on both coppers, tented (no mask opening). Drill: in the plated (PTH) file.

### Copper pours (F2-US-45)

- **Tool «Plano».** Two clicks draw a rectangle on the active layer; a select gives its net (by default the net with the most pads, usually ground). The net is anchored to a part and pin, so it keeps its name when the circuit changes.
- The pour keeps a clearance from copper of other nets (the larger of the rule clearance and 0.4 mm), is clipped to the board minus the edge clearance and joins the pads of its net that it touches, even with no track.
- Connectivity reads the pour through a raster (cells of at least 0.1 mm, about 200 000 cells at most); a piece cut off from its net is reported in the DRC as an island, and a pour whose net pad is gone is reported too.
- Gerber: a region (G36/G37) and clear-polarity knock-outs (`%LPC%`), then the pads and tracks in dark polarity.
- On screen: the pour of the active layer at 60 % opacity, the other at 40 %.

### Keep-out areas (F2-US-46)

**Tool «Zona prohibida».** Two clicks draw a rectangle that forbids tracks, vias and pours on both layers. The document stores the layers and what is forbidden per area, so a file can narrow it; the interface does not offer that choice yet. The DRC reports what enters it; the autorouter goes around it.

### Teardrops and mounting holes (F2-US-47)

- **«Gotas en pads y vías»** (board option): a small trapezoid of copper where a track meets a round pad or a via. Generated from the board, not stored; DRC clean; written to the copper Gerber as regions.
- **«Agujeros de montaje M3 en las esquinas»** (board option): four non-plated 3.2 mm holes 4 mm in from each corner, only when the board is at least 14 mm on each side. Own NPTH drill file; copper must keep clear of them.

### Autorouter (F2-US-48)

**«Autorrutear lo pendiente».** An own grid A* router: 0.635 mm grid, 8 directions (diagonals only when both orthogonal neighbours are free), a bend penalty, a via cost of 10 cells by default, one or two layers, 4 s limit. Obstacles are copper of other nets grown by clearance plus half the track width, the board edge, mounting holes and keep-outs; pours are not obstacles. Shortest connections first; the result is one undo step. What it cannot route stays in the ratsnest; what it routes never breaks the rules.

### SMD, TO-126, wide DIP and bottom-side parts (F2-US-49)

- **Property «Montaje en la PCB»** (inspector): resistor and LED tht, 0805 or 1206; non-polarised capacitor tht, 0805 or 1206 (the electrolytic stays radial); diode and zener tht or SOD-123; DIP chips dip, dip600 (rows 15.24 mm) or SOIC-8 (1.27 mm pitch, rows 5.4 mm). It changes only the footprint, not the electrical model. Unknown values fall back to the default.
- **Transistor packages** TO-126 (leads 2.29 mm, oval pads) and SOT-23 (pin 1 base or gate, 2 emitter or source, 3 collector or drain), with generic limits.
- **Bottom side (B).** The footprint is mirrored (x → −x before the rotation); its SMD pads go to the bottom copper and paste, its silkscreen to the bottom legend. SMD pads exist only on their side; the overlap check compares parts on the same side when one of them is SMD.
- Footprints are drawn from generic nominal measurements; no footprint library is copied.
- **Old boards (F2-US-49.5).** Every new field of the board document is optional (`vias`, `pours`, `keepouts`, `teardrops`, `mountHoles`, `side`); a 1.9.0 board opens, builds and saves unchanged; malformed values are rejected.

### Fabrication files (F2-US-50)

- **Pick-and-place CSV** («Posiciones para montaje (.csv)»): Designator, Value, Package, Mid X (mm), Mid Y (mm), Rotation, Layer, Mount; centre from the bottom-left corner of the board; cells quoted only when needed.
- **IPC-D-356 netlist** («Netlist IPC-D-356 (.ipc)»): fixed 80-column records, `UNITS CUST 1` (metric), 317 (through-hole) and 327 (SMD) records per pad, vias as test points, same net name on connected pads, ends with `999`.
- **Gerber ZIP** gains paste layers (only when a side has SMD pads), a bottom silkscreen (only when a part is on the bottom), pour and teardrop regions, vias in the PTH file and an NPTH file for the mounting holes.

### 3D board and enclosure (F2-US-51)

- **2D / 3D switch** in the PCB panel (loaded on demand): the 1.6 mm substrate with every hole, both faces painted from mask, copper and silkscreen, one generic body per footprint (box, cylinder, axial or dome sized from the footprint and variant), bottom parts below the board, orbit camera, theme lights. Bodies are generic, not manufacturer models.
- **«Caja para la placa (.stl)»**: an open box from the outline (wall 2 mm, clearance 1 mm), posts under the mounting holes with 2.5 mm pilot holes, the board lifted above the bottom parts (3 mm at least), 2 mm over the tallest part, a slot for the J1 header on the nearest wall, an optional lid with a lip. Same frame and print rules as the EV-1 box.

### Example

**«PCB avanzada: 555 en SMD»** (`pcbsmd`): a 555 blinker with 0805 parts and a SOIC-8 555, R3 on the bottom, a 46 × 32 mm board, mounting holes, teardrops, a keep-out and a ground pour on the bottom copper; the autorouter lays it out when it opens (20 tracks, 5 vias, DRC clean).

## Out of scope (documented in ROADMAP P-307, P-308)

- **STEP export**: evaluated, not delivered (no permissively licensed STEP kernel or verifier works in the browser; OpenCascade.js is LGPL-2.1; a hand-written AP214 writer could not be checked by an independent reader).
- Autorouter rip-up and retry, push-and-shove; thermal reliefs and removal of pour islands; polygon pours and keep-outs; arbitrary board outline and cut-outs.
- SMD and per-package bodies in the circuit (breadboard) 3D view, which still shows TO-92 bodies for TO-126 and SOT-23.
- An independent IPC-D-356 parser, and a check of any file by a board house, an assembler or a test house.

## Non-functional

- Measured in Node (80 × 60 mm boards): autorouter 12–72 ms on the examples (LED, 555, 4017, seven-segment, BCD, 595); the advanced example builds with autorouting in 47 ms; the 3D board in about 55 ms.
- All colours from `src/theme/` (`PCB3D_COLORS`); ES/EN texts complete; no new dependency.
