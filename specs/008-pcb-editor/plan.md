# Basic PCB editor — plan

Decision record: [ADR 0015](../../docs/decisions/0015-pcb-editor-and-gerber.md).

## Modules

| Module | Role |
|---|---|
| `src/circuits/pcb/doc.ts` | Stored PCB (`doc.pcb`): board size, placement by part id (header key `header`), tracks, rules; defaults and validation. No runtime imports, so `model.ts` can validate it. |
| `src/circuits/pcb/footprints.ts` | Own through-hole footprints from the pin grid (2.54 mm) and the part variant, with overrides for DIP rows, push button, seven-segment, relay, TO-92/TO-220, radial capacitors, terminal blocks, buzzer and headers; header footprint for the EV-1 nets. |
| `src/circuits/pcb/board.ts` | Board from circuit: reference designators, J1 header, automatic placement in free rows, world pads with nets from `buildNetlist`; geometry (capsules and polygons); connectivity (DSU), ratsnest (Kruskal per net); DRC. |
| `src/circuits/pcb/gerber.ts` | Gerber RS-274X writer (copper, mask, silkscreen, outline), Excellon drill file, store-only ZIP with own CRC-32. |
| `src/circuits/pcb/example.ts` | The "LED and battery" circuit placed and routed on a 34 × 22 mm board. |
| `src/circuits/pcb/view.ts` | SVG view in millimetres: pan and zoom, drag on the grid, R rotates, track tool (T), layer (L), width, delete, side panel with board size, DRC list and export. Every edit goes through the circuit store (undo, autosave). |
| `src/circuits/ui/workspace.ts` | Fourth view button "PCB", key routing while it is shown, zoom/fit delegation, example opens the PCB view, shared export file name. |
| `src/theme/themes.ts`, `tokens.ts` | PCB colours (`pcbBoard`, `pcbCopperF`, `pcbCopperB`, `pcbPad`, `pcbSilk`, `pcbDrill`, `pcbRats`, `pcbDrc`): physical objects, the same in light and night. |

## Tests

- `tests/unit/pcb.test.ts` — footprint variants and sizes, board from circuit, auto-placement, validation and JSON round trip, connectivity, every DRC kind, and the exported files read back with `@tracespace/parser` (dev dependency only); ZIP CRC-32.
- `e2e/pcb.spec.ts` — example in the PCB view, DRC clean, ZIP download unzipped and parsed in the test; drag, rotate, undo, route on both layers, dangling end, delete, board size limits, reload; English and night, a short reported, redraw time.
