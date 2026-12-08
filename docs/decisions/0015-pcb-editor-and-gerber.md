---
status: accepted
date: 2026-12-07
---

# Basic PCB editor in the circuit document, with own Gerber and Excellon writers

## Context and Problem Statement

P-405 asks for a basic PCB editor: footprints, placement, two-layer tracks, an outline, a simple DRC and Gerber plus Excellon export, validated with an independent reader, without claiming manufacturability unless verified. The app is browser-only (no server), the main repository and bundle may only hold permissive licences, and code from GPL editors or routers may not be used. The PCB has to stay in step with the circuit the user already built.

## Considered Options

* A separate PCB document that imports a netlist file
* A `pcb` section inside the circuit document, connections always taken from the circuit's netlist
* Embedding an existing open-source PCB tool

## Decision Outcome

Chosen option: **a `pcb` section in the circuit document** (`src/circuits/pcb/`) with own footprints, DRC and file writers.

* The PCB stores only what the user decides: board size, footprint positions and rotations (by part id), tracks (layer, width, points) and rules. Nets are never stored: they come from `buildNetlist` every time, so the PCB follows circuit edits. Parts added later get a free spot; parts removed vanish with their footprint.
* Footprints are generated from the part's pin positions (0.1 in grid) and variants, with own overrides where the breadboard drawing differs from the real package (DIP rows, push button, seven-segment rows, relay). The EV-1 is off-board: its used pins become a header.
* Connectivity on the board is geometric: a track joins the pads its points fall in and the tracks it touches on the same layer; through-hole pads join both layers. DRC uses exact distances between capsules (tracks, round and oval pads) and polygons (square pads, outline).
* Gerber RS-274X (metric, 4.6 format, standard apertures C, R and O, X2 file attributes) and Excellon (metric, plated) are written by our own code from the published format descriptions. Files are zipped in the browser with an own store-only ZIP writer.
* Tests read the files back with `@tracespace/parser` (MIT, with `moo`, BSD-3-Clause), a development dependency that is not bundled. The Excellon header ends with `M95` (the parser stops reading after a `%` header end; both forms are in the published description).

### Consequences

* Good, because the PCB, the circuit and the simulation share one source of truth; old projects open unchanged (the field is optional).
* Good, because no third-party PCB code or footprint library is used, so the licence stays clean.
* Bad, because the footprints are generic and the DRC is simple; the export is checked by a parser, not by a board maker, so manufacturability is not claimed.
* Neutral, because vias, pours, autorouting, SMD and the 3D board view are left to P-410.
