# Advanced PCB — plan

Decision record: [ADR 0020](../../docs/decisions/0020-advanced-pcb.md).

## Modules

| Module | Role |
|---|---|
| `src/circuits/pcb/doc.ts` | Optional fields of the board document: `side` of a placement, `vias`, `pours` (layer, net anchored to a part and pin, outline, clearance), `keepouts` (outline, layers, what is forbidden), `teardrops`, `mountHoles`; defaults `VIA_DEFAULT`, `POUR_CLEARANCE`, `MOUNT_HOLE`; `mountHoles()`; validation of every new field. |
| `src/circuits/variants.ts` | Packages TO-126 and SOT-23 with their limits; the `Mount` property (`tht`, `0805`, `1206`, `sod123`, `dip`, `dip600`, `soic`), `mountsOf` and `mountOf`. |
| `src/circuits/pcb/footprints.ts` | SMD footprints (chip 0805 / 1206, SOD-123, SOIC-8, SOT-23), TO-126 and DIP-600; a generic 3D body (`Body3d`) for every footprint. |
| `src/circuits/pcb/board.ts` | Board built from the document: pads with their layers, bottom-side mirroring (`fpWorld`), vias, pours clipped (`clipRect`) with knock-outs and a raster fill, connectivity with pours and vias, islands, teardrops, DRC kinds `keepout`, `pourNet`, `island`. |
| `src/circuits/pcb/autoroute.ts` | Grid A* router: per-layer `Int32Array` grids, obstacles grown by clearance and half width, 9 heading states, bend and via costs, time limit, collinear points merged. |
| `src/circuits/pcb/gerber.ts` | Regions, polarity, paste and bottom silkscreen layers, vias in PTH and an NPTH file. |
| `src/circuits/pcb/fab.ts` | Pick-and-place CSV and IPC-D-356 (80-column records). |
| `src/circuits/pcb/board3d.ts`, `view3d.ts` | 3D board scene (substrate with holes, painted faces, bodies) and its renderer with an orbit camera, loaded on demand. |
| `src/circuits/pcb/enclosure.ts` | Box from the outline with posts, pilot holes, header slot and lid, with the CSG of the editor. |
| `src/circuits/pcb/example110.ts`, `examples.ts` | The example «PCB avanzada: 555 en SMD» (`pcbsmd`). |
| `src/circuits/pcb/view.ts` | Tools Vía, Plano, Zona prohibida; flip (B); layer change with a via; board options; autorouter button; 2D/3D switch; downloads. |
| `src/circuits/ui/workspace.ts`, `i18n.ts`, `circuits.css` | The «Montaje en la PCB» select in the inspector; ES/EN texts; styles. |
| `src/theme/tokens.ts` | `PCB3D_COLORS`. |

## Tests

- `tests/unit/pcb110.test.ts` (27 tests) — F2-US-44 (vias), F2-US-45 (pours, islands, clipping), F2-US-46 (keep-outs), F2-US-47 (teardrops, mounting holes), F2-US-48 (autorouter, dense board, one layer), F2-US-49 (mounts, SMD footprints, SOT-23, TO-126, DIP-600, bottom side), F2-US-49.5 (old boards, malformed fields), F2-US-50 (pick-and-place, IPC-D-356), F2-US-51 (3D board, enclosure).
- `e2e/pcb110.spec.ts` (6 tests) — the advanced example (light), autorouter in one undo step, via / pour / keep-out tools (night), the mount select and the BOM, the 3D view (English), the downloads and saving with the project.
- Measurements in the unit environment are listed in the spec.
