# 3D editor — plan

## Architecture

The editor is a static Vite + TypeScript + Three.js application. There is no backend. The canonical design is [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

- `src/core/` owns the immutable document, primitives (`geometry.ts`), CSG (`csg.ts`), commands and undo (`ops.ts`, `history.ts`), and import/export (`stl.ts`, `importers.ts`, `serialize.ts`, `library.ts`).
- `src/ui/` owns the shell (`app.ts`), WebGL viewport and gizmos (`viewport.ts`), and i18n.
- `src/config.ts` holds the product name and storage prefix.

CSG uses vendored manifold-3d (Apache-2.0). The npm package was not used because it pulled `sharp` / libvips (LGPL). `three-bvh-csg` remains a fallback. CSG still runs on the main thread with a geometry cache so moves do not recompute; a worker is a known 1.1 item (F1-US-25.3). See ADR 0003.

## Interaction

- Handles, arrow keys, and inspector fields all mutate the same document through commands so undo stays consistent.
- Body drag (decision in ADR 0008-related product close-out) moves the selection on the workplane with grid snap; one undo step per drag; Alt+drag copies.
- Viewport picking must not run before the first render (a past bug).

## Persistence

Projects autosave in IndexedDB. The file format is versioned JSON (`.elecvocad.json`). After circuits shipped, the same file may also contain a `circuit` section (see 002).

## Testing

- Unit tests in `tests/unit/` (`geometry`, `csg`, `ops`, `io`, `history`, `font`, `library`, …).
- Playwright flows in `e2e/editor.spec.ts`.
- Title tests with the criterion id when covering one.

## Risks

- Large STL imports (on the order of 500k triangles) can take tens of seconds; a ≤10 s target is deferred to 1.1 (F1-US-21.8). Show progress and keep the UI usable.
- Formal fps measurements on a reference laptop are still missing for several performance criteria.
- Do not edit `vendor/manifold-3d/` except for a documented, unmodified upgrade.
