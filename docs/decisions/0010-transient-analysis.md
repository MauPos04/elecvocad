---
status: accepted
date: 2026-12-07
---

# Time-domain simulation with an own fixed-step MNA solver

## Context and Problem Statement

1.1.0 adds capacitors, inductors, transistors, a signal generator and an oscilloscope (ROADMAP P-401, P-201). The 1.0 engine solves DC operating points with piecewise-linear diodes and averages PWM. The new parts need a time-domain solution that runs in the browser main thread at real time, keeps every 1.0 circuit unchanged, and uses only code and models the project may publish under Apache-2.0.

## Considered Options

* Embed a SPICE engine compiled to WebAssembly (ngspice is BSD-3 but large; most SPICE forks or wrappers carry GPL/LGPL parts or manufacturer model files)
* Use a JavaScript circuit library from another simulator
* Extend the own modified-nodal-analysis code with a transient solver written from published textbook equations

## Decision Outcome

Chosen option: **own transient solver**, in `src/circuits/sim/analog.ts` and `transient.ts`.

* Integration: BDF2 (second-order Gear) with a fixed step, backward Euler on the first step and after a step change. Stable for stiff RC/RL circuits; second-order accurate. Step ≤ 20 µs, reduced for fast sources and LC circuits.
* Non-linear parts: Newton–Raphson with junction-voltage limiting for bipolar transistors (Ebers–Moll transport form, generic parameters) and gate-step limiting for MOSFETs (square law with channel-length modulation). Diodes and LEDs keep the 1.0 piecewise-linear model so their thresholds and alerts do not move.
* Routing: only circuits that contain a time-domain part (`ANALOG_TYPES`) use the new path. Others keep the 1.0 `solveDC` path and the 1.0 test results.
* Real time: the simulated clock advances by what the measured step cost allows within the frame budget; heavy circuits slow down (shown as ×0.5 …) instead of blocking the UI.
* Models and parameters come from standard textbook equations with own generic values. No manufacturer SPICE files, no code copied or translated from other simulators.

### Consequences

* Good, because no new dependency and no license risk; the solver is ~600 lines that the tests pin against analytic results.
* Good, because 1.0 circuits keep bit-identical results.
* Bad, because there is no adaptive step or error control: very fast edges in large circuits may need a smaller step than the fixed rules choose. Documented as a simplification.
* Bad, because models are generic: the simulator teaches behaviour (charge, ringing, switching, gain), not device-accurate values.
* Neutral, because moving the solver to a Web Worker stays possible (ROADMAP P-306) if a future circuit size misses the frame budget.
