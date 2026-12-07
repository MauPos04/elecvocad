---
status: accepted
date: 2026-12-07
---

# Vendor manifold-3d for CSG


## Context and Problem Statement

Boolean operations (union, subtract holes, intersection) must produce watertight meshes suitable for 3D printing, under a license compatible with ADR 0001.

## Considered Options

* `three-bvh-csg` alone
* The `manifold-3d` npm package
* Vendored `manifold-3d` core files, with `three-bvh-csg` as fallback

## Decision Outcome

Chosen option: "Vendored manifold-3d core files, with three-bvh-csg as fallback." `three-bvh-csg` alone does not reliably produce watertight meshes. The npm `manifold-3d` package depended on `sharp` / libvips, whose optional binaries are LGPL, which this repository forbids. The maintainers copied unmodified `manifold.js`, `manifold.wasm`, typings, LICENSE, and README from manifold-3d 3.5.5 into `vendor/manifold-3d/`.

CSG currently runs on the main thread with a geometry cache. A worker implementation remains a backlog item, not a reversal of this engine choice.

### Consequences

* Good, because printed parts can be closed manifolds under Apache-2.0.
* Good, because the license checker can treat the vendor tree as first-class.
* Bad, because upgrades are manual, and the engine must not be edited in place.

