---
status: accepted
date: 2026-12-07
---

# Mixed-signal devices on the time-domain solver

## Context and Problem Statement

1.2.0 adds logic gate chips, the 555 timer, a 595-type shift register and a relay (ROADMAP P-402). Their outputs depend on internal digital state (latches, registers, a contact) and on edges, not only on node voltages. The board program can produce several edges within one 20 µs solver step (`shiftOut` writes 24 pin changes in about 100 µs). The models must be our own, run in real time in the browser and keep every 1.0 and 1.1 circuit unchanged.

## Considered Options

* A separate event-driven digital simulator coupled to the analog solver
* Behavioural sources only, evaluated inside the Newton loop
* Devices evaluated between solves, with short settling steps when an output changes

## Decision Outcome

Chosen option: **devices evaluated between solves with 1 ns settling steps** (`src/circuits/sim/devices.ts`, `TransientCircuit.settle`).

* A device owns ordinary solver elements: logic outputs are sources pointed at VCC (high) or GND (low) through 50 Ω, or 1 GΩ when off; switches are resistors (0.05 Ω / 1 GΩ). Output current is drawn from the chip's supply net.
* After each solver step, and right after the board changes a pin, every device reads the node voltages, updates its state and outputs. If anything changed, the solver takes a 1 ns step and the devices look again, up to 40 passes. A chain of gates settles one gate per pass, about a real propagation delay.
* Thresholds: half the supply for logic; the 555 compares with CTRL and CTRL/2 from its internal divider. Pull-in and drop-out of the relay are 75 % and 25 % of the rated coil current.
* The op-amp is a smooth element (`O`) inside the Newton loop instead: it has no state and needs a continuous transfer for stable feedback circuits.
* Models are written from the published logic functions and block diagrams with own generic parameters; no manufacturer model files.

### Consequences

* Good, because the existing solver, alerts, oscilloscope and 3D view work unchanged with chips; no new dependency.
* Good, because every board edge is seen, so `shiftOut` and clocked logic behave as on hardware.
* Bad, because a changed step size forces a matrix rebuild (fixed in the same release; covered by a regression test) and settling passes cost time: the 595 example peaks at 19 ms per frame.
* Bad, because there are no timing parameters (setup, hold, propagation) and an oscillating loop of gates is cut after 40 passes per instant.
* Neutral, because an event-driven digital engine remains possible later if larger logic circuits need it.
