# Basic PCB editor — specification

**Feature:** 008-pcb-editor  
**Release:** 1.5.0 (ROADMAP P-405)  
**Detailed criteria:** [docs/ACCEPTANCE-PHASE2.md](../../docs/ACCEPTANCE-PHASE2.md) rows F2-US-32.1 … 32.8.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decision:** [ADR 0015](../../docs/decisions/0015-pcb-editor-and-gerber.md).

## Why

A learner who has a circuit working on the breadboard wants to make it permanent. The next step is a printed circuit board: the same parts and connections, laid out on a small board, with copper tracks instead of wires. A basic editor in the same app, fed by the same circuit, shows how the breadboard becomes a board and produces the files a board maker reads (Gerber and Excellon).

## In scope

- **A fourth view, "PCB"**, next to 2D, 3D and Schematic, built from the same circuit document. Saved inside the project (`pcb` field of the circuit, optional: projects without it open unchanged).
- **Footprints** (own, drawn from the pin spacing of each part and generic package measurements): through-hole only. Axial resistor with the pitch of its power rating (7.62–20.32 mm), axial diode and inductor, radial capacitor (2.54 or 5.08 mm by can size), 3 mm/5 mm LED, RGB LED, TO-92 and TO-220 transistors in the pin order chosen in the inspector, DIP-8/14/16 (7.62 mm rows), 6 × 6 mm push button, slide switch, trimmer potentiometer, photoresistor, temperature sensor, buzzer, seven-segment display (15.24 mm rows), relay, 1 × 16 LCD header, 1 × 4 sensor header, servo 1 × 3 header, 2-pin terminal blocks for batteries and the motor. Pin 1 has a square pad.
- **Off-board connections:** the EV-1 board is not placed on the PCB; the nets that reach it become a pin header (J1) with one pad per EV-1 pin used, labelled with the pin name. Breadboards only contribute connections; instruments (multimeter, oscilloscope, generator) are left out.
- **Placement:** drag footprints (1.27 mm grid), rotate (R, 90°), flip to the bottom side is not in scope. New parts are placed in a free row; removed parts disappear.
- **Board outline:** a rectangle; width and height in mm in the side panel (10–300 mm).
- **Tracks on two layers** (top and bottom copper): click a pad, click bend points, click the end pad; width 0.25–3 mm (default 0.5 mm); layer switch (L); delete (Del). Through-hole pads exist on both layers, so a net can change layer at a pad. No vias (P-410).
- **Ratsnest:** thin lines show the connections still to route, from the netlist; routed connections disappear.
- **Simple DRC:** clearance between copper of different nets (default 0.25 mm), minimum track width (0.25 mm), copper to board edge (0.5 mm), parts outside the outline, overlapping footprints (courtyards), unrouted connections, and a track that ends nowhere. Each error has a position and highlights on the board.
- **Export:** a ZIP with Gerber RS-274X files (top and bottom copper, top and bottom solder mask, top silkscreen, board outline) and an Excellon drill file (plated holes, metric). The files are generated in the browser; nothing is uploaded.
- **Validation:** the exported files are read back in the tests by an independent, MIT-licensed Gerber/Excellon parser used only as a development tool (not shipped).
- Example ("PCB: LED and battery"): a 34 × 22 mm board with the 9 V terminal block, the resistor and the LED, already placed and routed on both layers, with DRC clean. Loading it opens the PCB view.

## Acceptance

- **F2-US-32.1** Opening the PCB view SHALL create one footprint per part that has one, and a J1 header for the EV-1 nets; every pad SHALL carry the net of its pin.
- **F2-US-32.2** Footprint geometry SHALL follow the variant: resistor pitch by power rating, transistor pad order by pinout, capacitor pitch by can size, DIP rows 7.62 mm apart, pin 1 square.
- **F2-US-32.3** Placement and rotation SHALL snap to the 1.27 mm grid, be undoable and saved with the project; old projects SHALL open without a PCB.
- **F2-US-32.4** A track drawn from pad to pad SHALL connect them on its layer and remove the ratsnest line; a track touching a pad of another net SHALL be reported as a short.
- **F2-US-32.5** DRC SHALL report clearance, width, edge, outside-board, overlap, unrouted and dangling errors with their positions, and SHALL be clean for the example.
- **F2-US-32.6** The Gerber files SHALL parse with an independent reader: one flash per pad on copper and mask layers, one draw per track segment with the track width, the outline as a closed rectangle of the board size; the drill file SHALL list one hit per hole with the right tool diameters.
- **F2-US-32.7** All texts in Spanish and English; light and night themes; the editor responds within a frame for the example.
- **F2-US-32.8** The documentation SHALL state that the export has not been checked by a board manufacturer and that the user must review it before ordering.

## Simplifications

- Through-hole only; no SMD footprints, no vias, no copper pours, no autorouter, no bottom-side parts (P-410).
- Pads are round, square or oval; clearance is checked between the exact pad and track shapes, but the solder mask is a fixed 0.1 mm expansion and there is no paste layer (no SMD).
- Silkscreen holds outlines and pin-1 marks only, no reference text (the side panel lists the references).
- Track corners are straight joints (no arcs); 45° is not enforced.
- The footprints are generic; real parts may differ (check the part's data before ordering).
- **Manufacturability is not claimed:** the files were checked with an independent parser in the tests, not by a board maker.
