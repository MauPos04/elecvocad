# Schematic view, logic and integrated circuits — plan

Decision record: [ADR 0011](../../docs/decisions/0011-mixed-signal-devices.md).

## Modules

| Module | Role |
|---|---|
| `src/circuits/sim/devices.ts` | Mixed-signal devices: `gateChip` (AND, OR, NAND, NOR, XOR, NOT), `timer555`, `shiftRegister` (595 type), `relay`. Each owns solver elements (output sources, switches, internal resistors), reads node voltages after a solve, keeps its digital state and returns whether an element changed. `save()` / `load()` keep latches and registers across rebuilds. |
| `src/circuits/sim/analog.ts` | New element `O` (op-amp: tanh transfer, rails 0.1 V inside the supplies, Norton output with 75 Ω, Newton limiting). The static matrix is rebuilt when the step changes (needed by the 1 ns settling steps). |
| `src/circuits/sim/circuit.ts` | `buildCircuit` creates devices and internal nodes (relay coil), the op-amp and the seven-segment diodes; `deriveResult` adds logic levels, 555 latch, register bits, relay contact, segment brightness; only the pins a chip needs raise «unconnected». |
| `src/circuits/sim/transient.ts` | `settle()`: after each step and after each change of the board pins, devices react; while any output changes the solver takes 1 ns steps (at most 40 passes per instant). Device memory saved per part across rebuilds. |
| `src/circuits/mcu/interp.ts` | `shiftOut`, `shiftIn`, `MSBFIRST`, `LSBFIRST` (about 12 µs per bit). |
| `src/circuits/catalog.ts`, `variants.ts` | DIP pinouts (rows 2 steps apart, straddling the breadboard gap), seven-segment and relay pins, IC references, relay coil ratings, display common pin. |
| `src/circuits/ui/draw.ts` | 2D drawings: DIP chip (notch, pin-1 dot, generic text, pin names), seven-segment digit with lit segments, relay with coil and moving contact. |
| `src/circuits/ui/schematic.ts` | Schematic builder: own symbols (resistor, capacitor, inductor, diode, LED, sources, switches, transistors, op-amp), boxes with pin names for chips and the board, ground and supply symbols, nets as a Manhattan minimum spanning tree. |
| `src/circuits/ui/workspace.ts` | Third view «Esquema» in the view switch, SVG export, inspector fields (IC reference, display common and colour, relay coil). |
| `src/circuit3d/models/ics.ts` | 3D models: DIP-8/14/16, seven-segment display with lit segments, relay. |
| `src/circuits/examples.ts` | Six examples: 555 blinker, op-amp amplifier, 595 with eight LEDs, seven-segment counter, relay with transistor and flyback diode, AND truth table. |

## Tests

- `tests/unit/ics.test.ts` — truth tables, unpowered outputs, gate chain, 555 frequency and duty, reset, `shiftOut`/`shiftIn`, seven-segment polarity, relay pull-in and pin alert, behaviour of the six examples.
- `tests/unit/opamp.test.ts` — inverting, follower, non-inverting, clipping, comparator, unpowered.
- `tests/unit/transient.test.ts` — step change regression (matrix follows the new step).
- `tests/unit/circuit3d.test.ts` — DIP bodies and legs, lit segments, relay body.
- `e2e/ics.spec.ts` — examples running in the UI, schematic view and export, palette, inspector, save and reopen, English, light/night/3D screenshots.
