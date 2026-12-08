# Every 3D shape back in the catalogue, and 3D examples — specification

**Feature:** 007-3d-shapes  
**Release:** 1.4.0 (ROADMAP P-404)  
**Detailed criteria:** [docs/ACCEPTANCE.md](../../docs/ACCEPTANCE.md) rows F1-US-01.3 and F1-US-01.5; rows F1-US-29.1 … 29.3 below.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decision:** [ADR 0014](../../docs/decisions/0014-restore-3d-shapes.md).

## Why

The circuits refocus hid thirteen of the sixteen 3D shapes so the catalogue would only offer what an enclosure needs. Users still want to model simple objects (a key ring, a toy, a gear) next to their circuits. The shapes never left the engine, so old projects kept them; only the catalogue lost them.

## In scope

- The Basic tab offers the sixteen shapes again: box, cylinder, sphere, cone, pyramid, wedge, roof, half sphere, torus, tube, paraboloid, polygon, star, heart, gear and text. Box and cylinder stay first.
- Thumbnails, search, favourites, "most used", drawer, ⇧+click for holes and keyboard placement work for every shape as in 1.0.
- Five built-in **3D examples** under the shapes ("3D examples"): house, rocket, key ring, pair of gears, snowman. Each inserts editable shapes (holes already grouped with their solid) to the right of what is on the plane, selects them, frames the view and is removed by one undo. Together they use every shape.
- The app still opens in Circuit mode on a first visit; nothing in Circuit mode changes.

## Acceptance

- **F1-US-01.3** (restored) The catalogue SHALL offer all sixteen shapes; each SHALL be placeable from the catalogue and render.
- **F1-US-01.5** (restored) Search SHALL filter the sixteen shapes accent-insensitively; no match SHALL show the empty state.
- **F1-US-29.1** The 3D examples SHALL build editable shapes that sit on or above Z = 0, list in Spanish and English, and use every catalogue shape between them.
- **F1-US-29.2** Inserting an example SHALL not overlap existing shapes, SHALL select what it added and SHALL be undone in one step; the result SHALL be saved with the project and exported as a closed STL.
- **F1-US-29.3** A first visit SHALL still open in Circuit mode with Blink running.

## Simplifications

- Examples are fixed scenes with typical sizes; they are not parametric.
- The example list does not take part in search or favourites (the shapes it uses do).
