# Circuits — plan

## Placement

Circuits live in `src/circuits/` inside the same static app. The 3D editor is not a separate route. The project serializer adds a `circuit` section to the existing `.elecvocad.json` document (ADR 0006).

## Engine

- **Netlist** from breadboard geometry, pin positions, and wires (`sim/netlist.ts`).
- **DC solver:** small modified nodal analysis with piecewise diode models (`sim/mna.ts`, `sim/circuit.ts`). Not SPICE. No AC or transient analysis in 1.0.
- **MCU, 1.0 (ADR 0005):** a first-party interpreter for a documented Arduino C/C++ subset (`mcu/interp.ts` and friends) plus "Load firmware (.hex)" via `avr8js` (`mcu/hex.ts`, `mcu/avr-board.ts`). No compile server. Unsupported language features fail with a clear line-numbered error, never silently.
- **Scheduling:** the simulation is time-sliced on the main thread (about 8 ms per frame). A worker is only required if real-time ratio or UI jank misses the acceptance targets.
- **Blocks:** Blockly 13 generates the same subset the interpreter runs. Media files are vendored under `public/vendor/blockly-media/` (no CDN).

The supported interpreter subset and the license rationale are in [docs/FIRMWARE-COMPILE.md](../../docs/FIRMWARE-COMPILE.md).

## UI

- SVG workspace (`ui/workspace.ts`, `ui/draw.ts`): breadboard, EV-1 artwork (original), parts, wires.
- Code panel: CodeMirror for text, Blockly for blocks, serial monitor (`ui/code-panel.ts`, `ui/blocks.ts`).
- Wire colors follow an Okabe–Ito-friendly palette plus the red = 5 V / black = GND convention. Colours come from the design-system theme (`ThemeCircuits`); `src/circuits/colors.ts` exposes them as live objects refreshed on theme change.

## Compliance

- `scripts/check-brand-ui.mjs` fails if third-party board brand words appear in `src/`, `public/`, `index.html`, or the production bundle, with the documented exceptions (`.ino` export, user/block code, internal identifiers that are never shown).
- Examples, drawings, and sounds are original. Do not copy third-party simulator assets or GPL simulator code.

## Testing

- `tests/unit/circuit-solver.test.ts`, `arduino-interp.test.ts`, `circuit-engine.test.ts`, `circuit-examples.test.ts`
- `e2e/circuits.spec.ts` (blink rate, button, pot, brand gate, and related flows)
- Keep the acceptance map in `docs/ACCEPTANCE-PHASE2.md` in sync.

## Risks

- The interpreter is not full C++. The `.hex` path is the escape hatch. A WASM GCC toolchain is a later, separately licensed package.
- Main-thread simulation is fine for beginner circuits; watch frame budget above ~50 parts plus a board.
- Historical `docs/PHASE2-CIRCUITS.md` predates the closed decisions and must not be followed where it conflicts (Arduino Uno in the UI, blocks as a later phase, Blink at 1 Hz for `delay(1000)`).
