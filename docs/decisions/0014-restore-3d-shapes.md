---
status: accepted
date: 2026-12-07
---

# Offer every 3D shape again, with box and cylinder first

## Context and Problem Statement

The circuits refocus (Phase A, ROADMAP P-110) reduced the 3D catalogue to box, cylinder (also as a hole) and text, the shapes an enclosure for a circuit needs. The engine kept the other thirteen primitives (sphere, cone, pyramid, wedge, roof, half sphere, torus, tube, paraboloid, polygon, star, heart, gear) so old projects still load. The founder asked to bring them back in 1.4.0 (P-404) while the app keeps opening in Circuit mode. This reverses one part of a decision recorded in `STATUS.md`, so it is written down here.

## Considered Options

* Keep the reduced catalogue
* A separate "more shapes" tab
* All sixteen shapes in the Basic tab, enclosure shapes first, plus small built-in examples that use them

## Decision Outcome

Chosen option: **all sixteen shapes in the Basic tab, with box and cylinder first, and five built-in 3D examples** (`src/ui/catalog-state.ts`, `src/core/examples3d.ts`).

* The circuits-first experience does not change: a first visit opens in Circuit mode with Blink running, the Circuit mode switch and the "Generate case" dialog are untouched.
* Box and cylinder stay at the top of the list because enclosures are still the main use of 3D.
* The examples (house, rocket, key ring, pair of gears, snowman) are built with the ordinary document operations: the user gets plain shapes, some grouped with their holes, and one undo removes an example. Together they use every shape.
* No new geometry, dependency or file format: the shapes existed in the engine and in the project format since 1.0.

### Consequences

* Good, because users who learned the 1.0 editor get their shapes back and old projects show nothing they cannot add again.
* Good, because the tests that Phase A changed to add hidden shapes through the app API go back to placing them from the catalogue.
* Bad, because the Basic tab is longer; search, favourites and "most used" order (unchanged since 1.0) keep it manageable.
* Neutral, because the 3D editor remains secondary to circuits (product focus in `STATUS.md`).
