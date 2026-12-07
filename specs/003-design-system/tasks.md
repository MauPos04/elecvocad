# Design system — tasks

Checkbox state is relative to the **1.0 release candidate on `master`** (2026-12-07). The design system was merged with a two-parent merge of `theme-tokens` into `master`.

## Done

- [x] Token system, Taller de cobre default, night scheme, AA pairs including `boardEdge`
- [x] Self-hosted Inter and IBM Plex Mono
- [x] Visual P0 (elevation, radii, paper texture, motion, focus, status bar, glass)
- [x] 3D thumbnails, tooltips, contact shadows with auto-off above 80 shapes
- [x] Sectioned inspector, catalogue tabs and drawer, My parts, view cube, scheme control
- [x] `check:theme` and v2 acceptance map (`docs/ACCEPTANCE-DESIGN-V2.md`)
- [x] Foldable / resizable panels and light/dark scheme persistence
- [x] Merged into `master` with brand + theme + license checks all in `npm run check`
- [x] Circuit colours mapped to theme tokens (no leftover hard-coded circuit palette); Blockly and CodeMirror themed
- [x] Official logo B (Muesca) installed in `public/brand/` under the fixed filenames; provisional wordmark removed; SVGs audited
- [x] README screenshots regenerated (`docs/img/editor.png`, `docs/img/circuits.png` via `scripts/capture-readme.mjs`)
- [x] F1-US-18.2 re-ticked (view cube); F1-US-26.3 contrast note refreshed
- [x] Catalogue "Circuits" tab wired to the circuit workspace and examples

## Remaining

- [ ] Catalogue "Connectors" tab still shows "coming soon" (no 1.0 content planned)
- [ ] Re-measure contact-shadow GPU cost on a real laptop with 200 shapes

## Out of this feature

- Extra geometry parameters, oscilloscope chrome, and component drawing beyond what circuits already shipped.
