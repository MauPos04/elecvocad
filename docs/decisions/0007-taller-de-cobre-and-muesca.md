---
status: accepted
date: 2026-12-07
---

# Adopt Taller de cobre and the Muesca logo


## Context and Problem Statement

The first UI chrome used a graphite and teal/green palette that felt generic and too close to "PCB green." The product also needed an original mark that would not be confused with well-known 3D tools.

## Considered Options

* Keep the classic graphite + teal chrome
* Direction 1: Taller de cobre (warm paper, copper action color, ink-blue selection)
* Direction 2: Engineering blueprint (white, cobalt)
* Direction 3: Block box (cream, violet)
* Logo studies, including a first mark that was rejected for a visual resemblance to a well-known 3D application, and three geometry-only variants (Plano, Muesca, Placa)

## Decision Outcome

Chosen option: "Taller de cobre" as the default theme (with a night scheme), and logo variant **B, Muesca** (a copper cube with a cut corner and a 45° trace to a square pad). Self-hosted Inter and IBM Plex Mono. Official artwork must be installed at `public/brand/` using the filenames in `docs/BRANDING.md`. Until that kit is in place, a provisional typographic wordmark may exist on the design-system branch only as a documented stand-in — it is not the official mark.

### Consequences

* Good, because the product has a distinct, AA-checked identity and a color-blind-friendly wire palette.
* Bad, because the merge into `master` had to remap every circuit colour to tokens and replace the earlier placeholder favicon (done before 1.0).

