# Design system — specification

**Feature:** 003-design-system  
**Status:** Shipped in 1.0 on `master` (Taller de cobre default, official Muesca logo).  
**Source of detailed checkpoints:** `docs/ACCEPTANCE-DESIGN-V2.md`, `docs/THEMING.md` and `docs/BRANDING.md`.

## Why

The product needs a visual identity that is not a generic green "PCB" chrome and is not confused with other CAD tools. The chosen direction is **Taller de cobre** (Copper workshop): warm paper surfaces, copper as the action color, ink-blue for selection. Light and night schemes, WCAG AA contrast, and a richer editor (thumbnails, sectioned inspector, view cube) are part of 1.0.

## In scope

- Default theme: Taller de cobre, with a "noche" (night) scheme. Optional classic, "engineering blueprint", and "block box" palettes may remain for development (`?dev=1` or equivalent) but are not the product default.
- All UI, 3D scene, and circuit colors come from theme tokens (no ad-hoc hex in components after the theme lands).
- Self-hosted OFL fonts: Inter (UI) and IBM Plex Mono (dimensions, serial, numeric fields). No font CDN.
- Visual P0: three elevation levels, radius scale, light paper texture, reduced-motion-aware microinteractions, coherent focus rings, richer status bar, glass overlays.
- Functional P0/P1: real 3D catalogue thumbnails, tooltips with shortcuts, contact shadows (with an automatic off switch on large scenes), sectioned inspector, catalogue tabs and drawer, "My parts" library, navigable view cube, light/night/system scheme control.
- Official logo: variant **B, Muesca** — a copper cube with a cut corner and a 45° trace ending in a square pad. Light and dark wordmarks, icon, and favicons. The official kit is installed under the fixed `public/brand/` filenames.

## Accessibility

Theme pairs must meet WCAG AA (text ≥ 4.5:1, graphics ≥ 3:1). Night protoboard contrast was corrected with `boardEdge` `#8c7f70`. Circuit wire colors stay color-blind friendly (Okabe–Ito plus red/black power convention) and need a 1 px casing so yellow and white read on paper.

## Out of scope

- Extra typefaces named in early direction studies, unless they are later self-hosted on purpose.
- New geometry parameters that were not part of the visual v2 brief.
- Reproducing another vendor's chrome, logo, or color trademark.
