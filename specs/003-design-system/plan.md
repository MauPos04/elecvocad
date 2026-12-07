# Design system — plan

## Token architecture

- `src/theme/tokens.ts` — types and helpers.
- `src/theme/themes.ts` — palettes (`cobre`, `cobre-noche`, plus optional directions).
- `src/theme/index.ts` — apply theme, scheme (`light` / `dark` / `system`), persistence (`elecvocad:theme`, `elecvocad:scheme`).
- CSS uses variables only (`src/styles/main.css`, `src/styles/v2.css`). `scripts/check-theme.mjs` fails on raw `#rrggbb` / `rgb()` / `hsl()` / `0xRRGGBB` outside `src/theme/`.
- Circuit tokens (`ThemeCircuits`, `--circ-*`, `--wire-*`) are what the circuit renderer reads: `src/circuits/colors.ts` holds live objects refreshed from the active theme on every theme/scheme change. Do not add a second source of truth.

## Chrome and 3D

- Catalogue: `src/ui/catalog.ts`, `thumbs.ts` (offscreen Three.js renderer, cached, icon fallback).
- Inspector sections and "My parts": `src/ui/app.ts`, `src/core/pieces.ts` (IndexedDB `elecvocad-pieces`).
- View cube: `src/ui/viewcube.ts`, `viewcube-math.ts`.
- Contact shadows: `src/ui/viewport.ts`, budget in `src/core/perf.ts` (auto-off above 80 shapes).
- Fonts: `vendor/fonts/` (OFL-1.1), `src/styles/fonts.css`.

## Brand files

All marks live in `public/brand/` and are referenced from `src/brand.ts` (and `index.html` for the favicon). Fixed names are documented in `docs/BRANDING.md`: `logo.svg`, `logo-dark.svg`, `icon.svg`, `favicon.svg`, `favicon-32.png`, `favicon.ico`, `apple-touch-icon.png`. Do not leave a second favicon at `public/favicon.svg` once the kit is in place. SVGs must not include scripts, external hrefs, or colors absent from the theme.

The official Muesca artwork is the product mark and is installed in `public/brand/` (audited: no scripts, no external references, text as paths, colours from the theme).

## Merge history

`theme-tokens` was merged into `master` with a two-parent merge; `npm run check` includes both `check:brand` and `check:theme`, and the editor, circuits, v2 and showcase e2e suites pass.

## Testing

- `tests/unit/theme.test.ts` (including AA pairs), `brand.test.ts`, `catalog.test.ts`, `pieces.test.ts`, `viewcube.test.ts`, `tooltip.test.ts`, `panels.test.ts`, `perf.test.ts`
- `e2e/v2.spec.ts`, plus existing editor tests. Perf shadows e2e may require `PERF=1`.
