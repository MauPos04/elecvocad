# Every 3D shape back in the catalogue, and 3D examples — plan

Decision record: [ADR 0014](../../docs/decisions/0014-restore-3d-shapes.md).

## Modules

| Module | Role |
|---|---|
| `src/ui/catalog-state.ts` | `BASIC_SHAPES`: the sixteen shape types in catalogue order (box and cylinder first). |
| `src/core/examples3d.ts` | `EXAMPLES_3D`: five scenes built with `addPrimitive`, `setTransform` and `group` (holes fused with their solid); names in ES/EN; the shape types each one uses. |
| `src/ui/catalog.ts` | "3D examples" block under the shapes of the Basic tab (`examples-3d`, `example3d-<id>`). |
| `src/ui/app.ts` | `insertExample(id)`: one undo step, placed to the right of the existing bounds, selected, view framed, toast. |
| `src/ui/i18n.ts` | `examples3d`, `exampleInserted` (ES/EN). |

## Tests

- `tests/unit/examples3d.test.ts` — catalogue order and count, each example builds, declares the types it uses, sits on or above the plane, covers every shape, groups its holes.
- `tests/unit/catalog.test.ts` — sixteen items, search and "most used" order (1.0 expectations restored).
- `e2e/shapes3d.spec.ts` — sixteen shapes with real thumbnails, placing from the catalogue, first visit still in Circuit mode; each example inserted, no overlap, undo/redo, autosave reload, STL export, night and English screenshots.
- `e2e/editor.spec.ts`, `e2e/refocus.spec.ts` — 1.0 catalogue test restored; refocus test checks that the shapes are back and box and cylinder come first.
