# Time-domain simulation — plan

Decision record: [ADR 0010](../../docs/decisions/0010-transient-analysis.md).

## Modules

| Module | Role |
|---|---|
| `src/circuits/sim/analog.ts` | `AnalogSolver`: modified nodal analysis over the nets the parts touch; dense LU with partial pivoting (factor cached while the circuit is linear); companion models for C and L (BDF2, backward Euler on the first step and after a step change); Newton–Raphson with junction-voltage limiting (`pnjlim`) for BJTs and gate-step limiting for MOSFETs; diodes keep the piecewise-linear states of 1.0. |
| `src/circuits/sim/circuit.ts` | `buildCircuit` (netlist → tagged elements, shared by both paths), `needsAnalog(doc)`, `solveOperatingPoint` (routes R/V/I/D-only circuits to the 1.0 `solveDC`), `deriveResult` (alerts, LED state, meters, scope view). |
| `src/circuits/sim/transient.ts` | `TransientCircuit`: owns the solver, drives EV-1 pins as real waveforms (PWM, `tone`, servo pulses), chooses the step, advances to a target time under a frame budget, averages voltages and currents per frame, low-pass filters peak currents (100 µs) so inrush does not trip damage alerts, feeds the oscilloscope ring buffers. Keeps capacitor/inductor state across topology rebuilds (by `part:role`). |
| `src/circuits/sim/engine.ts` | Chooses the path when the simulation starts or the topology changes; in time-domain mode the simulated clock follows the measured step cost so the UI never freezes. |
| `src/circuits/variants.ts` | Generic ratings, sizes, package limits and pin orders; `pinsOf(part)` / `bodyOf(part)` in `catalog.ts` give per-instance pins and body boxes used by the netlist, the canvas, the 3D layout and the examples. |
| `src/circuits/ui/draw.ts`, `workspace.ts` | 2D drawings, oscilloscope screen and readouts, inspector fields (`parseQty` with SI prefixes). |
| `src/circuit3d/models/analog.ts` | 3D models: radial capacitor (electrolytic / ceramic), inductor, TO-92, TO-220, generator and oscilloscope cases. |

## Step choice

`h = min(20 µs, generator period / 200, PWM period / 100, scope sample period, LC period / 60)`, floored at 0.1 µs (LC floor 1 µs). The scope sample period is `10 · tdiv / 500`.

## Tests

- `tests/unit/transient.test.ts` — reference circuits with explicit tolerances (F2-US-26.1 … 26.6).
- `tests/unit/transient-engine.test.ts` — engine integration: routing, scope buffers, trigger, autoscale, pin waveforms, alerts, state kept across rebuilds, performance, `parseQty`.
- `tests/unit/circuit3d.test.ts` — 3D models of the new parts and theme colours.
- `tests/unit/variants.test.ts` — variant pins and sizes, rating and package alerts, old projects unchanged, examples free of rating alerts (F2-US-27).
- `e2e/analog.spec.ts` — examples, live time base, generator waveform, palette, SI entry, save/reopen, English, light/night and 3D screenshots.
