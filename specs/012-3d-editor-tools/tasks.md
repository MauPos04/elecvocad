# 3D editor tools — tasks

Checkbox state is relative to `feature/v1.9.0-3d-editor` (1.9.0, 2026-12-07).

- [x] Spec, plan and ADR 0019 (own `sketch` primitive normalised to a unit box, workspace JSON interpreted instead of code generated, own ZIP and 3MF from the published specification, own block and brick views, place on faces opt-in, no new dependencies)
- [x] Drawing: freehand, straight lines and Catmull–Rom curve on the workplane; closed outline or open line with width; extrude and revolve (10–360°, end caps); Ramer–Douglas–Peucker simplification; save and open
- [x] Four new shapes (capsule, hex nut, arrow, cross), 20 catalogue shapes, example «Mesa de taller»
- [x] «Poner sobre una cara» (O), the «Sobre caras» checkbox (off by default) and measure (K)
- [x] Quick group editing (double-click or E) with the bar «Editando el grupo · Terminar»
- [x] Local version history (IndexedDB `elecvocad-versions`, 5 minutes, 30 per project, 8 MB, restore as one undo step)
- [x] SVG for laser cutting (silhouette or slice, row or in place, red 0.01 mm hairline)
- [x] Block and brick views (own design, no studs, a view only)
- [x] 3MF export (own ZIP writer with CRC-32 and fixed dates, model XML from the published specification)
- [x] 3D code blocks (P-303): own Blockly blocks, workspace JSON interpreted directly, limits, group «Bloques» replaced on each run, saved as `blocks3d`
- [x] New colour tokens `LASER_COLORS` and `BLOCK3D_COLORS` and theme colours for the new shapes; ES/EN texts in `src/ui/i18n19.ts`
- [x] Unit tests (`tests/unit/editor19.test.ts`, criteria F1-US-50 … F1-US-58) and e2e (`e2e/editor19.spec.ts`, 7 tests); run times measured
- [x] Docs: acceptance rows F1-US-50 … F1-US-58, COMPLIANCE register, ARCHITECTURE, CHANGELOG, STATUS, ROADMAP, README (EN/ES), llms.txt, specs index
- [ ] Left out: STEP export (P-410), laser kerf compensation, engrave layer and nesting, 3MF compression, textures, print settings and several build plates, «if» and logic blocks and text or drawing shapes in code blocks, block and brick views as an export (see the spec)
