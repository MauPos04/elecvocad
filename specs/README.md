# Feature specs

Living, spec-anchored documents in the [GitHub Spec Kit](https://github.github.io/spec-kit/) layout. Each folder is one capability:

| Folder | Feature | Code | Detailed criteria |
|---|---|---|---|
| [001-3d-editor](001-3d-editor/spec.md) | 3D modeling editor | `src/core/`, `src/ui/` | [docs/ACCEPTANCE.md](../docs/ACCEPTANCE.md) (152 criteria) |
| [002-circuits](002-circuits/spec.md) | Circuits, EV-1, simulation | `src/circuits/` | [docs/ACCEPTANCE-PHASE2.md](../docs/ACCEPTANCE-PHASE2.md) (104 criteria) |
| [003-design-system](003-design-system/spec.md) | Taller de cobre visual system | `src/theme/`, `src/styles/`, `public/brand/` | [docs/ACCEPTANCE-DESIGN-V2.md](../docs/ACCEPTANCE-DESIGN-V2.md) |

In each folder: `spec.md` (what and why), `plan.md` (how), `tasks.md` (progress). Task checkboxes reflect the last reviewed **committed** state, which is documented at the top of each `tasks.md`. The detailed evidence tables in `docs/` remain authoritative for individual criterion status.

`.specify/feature.json` names the feature currently in focus. Changing a Git branch does not change it.

New work: follow [docs/METHODOLOGY.md](../docs/METHODOLOGY.md). Do not invent a fourth parallel layout.
