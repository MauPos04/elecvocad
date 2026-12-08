# Architecture decision records

Decisions that matter are recorded here using a short [MADR](https://adr.github.io/madr/) template. Filenames are `NNNN-short-title.md`.

Status is one of: proposed, accepted, deprecated, superseded by ADR-NNNN.

Do not delete an accepted ADR. If the choice changes, add a new record that supersedes it. Agents must read the relevant ADR before changing the area it covers.

| ID | Title | Status |
|---|---|---|
| [0001](0001-apache-2.0-license.md) | Apache-2.0 license | accepted |
| [0002](0002-product-name-elecvocad.md) | Product name Elecvocad | accepted |
| [0003](0003-csg-manifold-3d.md) | CSG engine: vendored manifold-3d | accepted |
| [0004](0004-ev-1-board-and-docs.md) | EV-1 board; Arduino only in docs | accepted |
| [0005](0005-firmware-interpreter-and-hex.md) | Interpreter + `.hex` / avr8js for 1.0 | accepted |
| [0006](0006-same-app-one-project-file.md) | Same app, one project file | accepted |
| [0007](0007-taller-de-cobre-and-muesca.md) | Taller de cobre and Muesca logo | accepted |
| [0008](0008-scope-1.0-and-interaction.md) | 1.0 scope, 1.1 backlog, body drag | accepted |
| [0009](0009-agent-handoff-methodology.md) | Spec-anchored hybrid for agent handoff | accepted |
| [0010](0010-transient-analysis.md) | Time-domain simulation with an own fixed-step MNA solver | accepted |
| [0011](0011-mixed-signal-devices.md) | Mixed-signal devices on the time-domain solver | accepted |
| [0012](0012-timed-peripherals-and-boards.md) | Timed peripherals on pin edges; several boards with their own clocks | accepted |
| [0013](0013-attiny85-evaluation.md) | ATtiny85 evaluation: feasible on avr8js, part deferred | accepted |
| [0014](0014-restore-3d-shapes.md) | Offer every 3D shape again, box and cylinder first | accepted |
| [0015](0015-pcb-editor-and-gerber.md) | PCB section in the circuit document, own footprints, DRC and Gerber/Excellon writers | accepted |
| [0016](0016-component-models-1-6.md) | Component models for 1.6.0: generic devices on the existing solver, own LED-strip API, NEC infrared timing | accepted |
| [0017](0017-debugger-buses-instruments.md) | Debugger, interrupts and buses for 1.7.0: interpreter-level debugging, bit-banged SPI and transaction-level I2C | accepted |
| [0018](0018-analyses-spice-subcircuits.md) | Analyses, SPICE exchange and subcircuits for 1.8.0: small-signal AC on the own solver, flattening for hierarchy, a generic SPICE subset, no noise or THD | accepted |
| [0019](0019-3d-editor-tools.md) | 3D editor tools for 1.9.0: an own sketch primitive, block programs interpreted from JSON, own ZIP and 3MF, own block and brick views, place on faces as an opt-in | accepted |
| [0020](0020-advanced-pcb.md) | Advanced PCB for 1.10.0: optional board fields, raster connectivity for pours, an own grid router, generic 3D bodies, own fabrication writers, STEP left out | accepted |
| [0021](0021-physics-lab.md) | Physics lab for 1.11.0: Rapier loaded on demand, a recorded run replayed in the 3D view; P-305 changed only for physics | accepted |
| [0022](0022-board-evaluation.md) | Board evaluation for 1.11.0: no micro:bit-type board and no Wi-Fi board | accepted |
