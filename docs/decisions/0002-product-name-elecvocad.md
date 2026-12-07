---
status: accepted
date: 2026-12-07
---

# Name the product Elecvocad


## Context and Problem Statement

The public product needed a unique name, not a working title and not a third-party trademark.

## Considered Options

* Several short coined names screened for npm and `.dev` availability
* Elecvocad (electronics + CAD)

## Decision Outcome

Chosen option: "Elecvocad". Informal checks found the `.com`, `.dev`, npm, and GitHub name free of an identical mark, with some nearby academic or plugin names (EvoCAD, ElectroCAD, Elevoc). A formal trademark search in every relevant office is still recommended before any commercial filing; residual risk from similar marks in classes 9/42 should be watched.

The intended GitHub repository is `MauPos04/elecvocad`. The name is centralized in `src/config.ts`, `package.json`, `index.html`, and the README.

### Consequences

* Good, because the identity is independent of other CAD products.
* Neutral, because domain purchase was explicitly not authorized; GitHub Pages may host a free demo after release checks pass.

