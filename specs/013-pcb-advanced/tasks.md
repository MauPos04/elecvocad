# Advanced PCB — tasks

Checkbox state is relative to `feature/v1.10.0-pcb-advanced` (1.10.0, 2026-12-07).

- [x] Spec, plan and ADR 0020 (optional board fields, raster connectivity for pours, own grid A* router, generic 3D bodies, own pick-and-place and IPC-D-356 writers, STEP evaluated and left out, no new dependencies)
- [x] Vias: tool, layer change while routing, connectivity, DRC, Gerber (tented) and PTH drill
- [x] Copper pours: tool, net select anchored to a pin, clearance, clipping, knock-outs, raster connectivity, islands in the DRC, Gerber regions
- [x] Keep-out areas: tool, DRC, autorouter obstacle
- [x] Teardrops and M3 mounting holes (NPTH file)
- [x] SMD footprints (0805, 1206, SOD-123, SOIC-8, SOT-23), TO-126, DIP-600 and the «Montaje en la PCB» property; bottom-side parts (B)
- [x] Autorouter (grid A*, one undo step) and its measurements on the examples
- [x] Pick-and-place CSV, IPC-D-356, paste and bottom silkscreen layers
- [x] 3D board view (on demand) and the enclosure from the outline
- [x] Example «PCB avanzada: 555 en SMD»; `PCB3D_COLORS`; ES/EN texts
- [x] Unit tests (`tests/unit/pcb110.test.ts`, F2-US-44 … F2-US-51) and e2e (`e2e/pcb110.spec.ts`, 6 tests)
- [x] Docs: acceptance rows F2-US-44 … F2-US-51, COMPLIANCE register, ARCHITECTURE, CHANGELOG, STATUS, ROADMAP (P-307, P-308), README (EN/ES), llms.txt, specs index
- [ ] Left out: STEP export (P-307); rip-up and retry, thermal reliefs, island removal, polygon pours and keep-outs, arbitrary outline, SMD bodies in the circuit 3D view, an independent IPC-D-356 parser (P-308)
