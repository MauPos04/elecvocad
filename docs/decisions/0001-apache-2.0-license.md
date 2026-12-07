---
status: accepted
date: 2026-12-07
---

# Use the Apache License 2.0


## Context and Problem Statement

The project is intended for public use and reuse, including by people who may ship it inside other products. A license had to be compatible with the chosen dependencies and to offer an express patent grant.

## Considered Options

* MIT
* Apache-2.0
* A copyleft license (GPL or AGPL)

## Decision Outcome

Chosen option: "Apache-2.0", because it is compatible with the runtime stack (MIT / Apache / ISC / BSD) and includes an express patent grant. Copyleft was rejected so downstream makers can combine the editor with other work without being forced into GPL. The `NOTICE` copyright holder is the generic "The Elecvocad Authors" (no personal names).

### Consequences

* Good, because the license gate in `npm run licenses` can allow a short list of permissive licenses and fail on GPL/AGPL/LGPL.
* Good, because manifold-3d (Apache-2.0) can be vendored in-tree.
* Bad, because a full avr-gcc toolchain (GPL) cannot live in this repository; it would have to be an optional separate package (ADR 0005).

