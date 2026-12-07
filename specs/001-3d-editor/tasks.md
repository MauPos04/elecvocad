# 3D editor — tasks

Checkbox state is relative to the **1.0 release candidate on `master`** (2026-12-07). Reconcile this list if `docs/ACCEPTANCE.md` is updated.

## Done

- [x] Core document, primitives, history, and project I/O
- [x] Viewport, gizmos, inspector, shortcuts, Spanish/English UI
- [x] Manifold CSG with hole grouping and fallback
- [x] Workplane on faces, ruler, align, notes, parametric gear
- [x] STL/OBJ/SVG import and STL/OBJ/glTF/SVG export
- [x] Local project library (IndexedDB)
- [x] Body-drag move with grid snap; Alt+drag copy
- [x] Drop zero-area triangles; reject invalid imported meshes
- [x] Content-Security-Policy on `index.html`
- [x] Playwright editor flows and Vitest coverage for the shipped criteria
- [x] F1-US-18.2 — navigable view cube (faces, edges, corners, drag, keyboard; `e2e/v2.spec.ts`)
- [x] Production CSP without `unsafe-eval`; test hooks hidden in production builds

## Partial or documented gaps (do not mark done without tests)

- [ ] F1-US-01.4 — placement limited to the visible plane edge (today: infinite workplane ray hit; sky cancels)
- [ ] F1-US-05.1 — corner-handle scale (width+depth / Shift proportional)
- [ ] F1-US-06.1 — on-canvas rotation angle overlay
- [ ] F1-US-10.4 — "E shows the plane of the selected shape"
- [ ] F1-US-10.7 — paste relative to the active workplane (today: world coordinates)
- [ ] F1-US-14.3 — pick the align reference by clicking the shape (today: a menu selector)
- [ ] F1-US-16.10 — preserve per-face colors in a group
- [ ] F1-US-24.5 — offer a download automatically when autosave fails
- [ ] F1-US-25.3 — run CSG on a worker thread
- [ ] F1-US-21.8 / large-STL performance — 500k triangles in ≤10 s (1.1)
- [ ] Formal fps measurements for F1-US-13.6, 19.8, 25.1, 25.2
- [ ] F1-US-28.1 Cruise (Could, not planned for 1.0)
- [ ] F1-US-18.6 dedicated touch mode (1.1)
- [ ] F1-US-05.2 Alt-scale-from-opposite-handle — likely won't fix: Alt is reserved for copy

## Deferred to 1.1

- [ ] F1-US-21.8 — large STL (500k triangles in ≤ 10 s)
- [ ] F1-US-18.6 — dedicated touch mode
- [ ] F1-US-25.3 — CSG on a worker
- [ ] Formal fps measurements

The other partials above ship with 1.0 as documented gaps (ROADMAP P-108); pick them up only when they become regressions or are scheduled.
