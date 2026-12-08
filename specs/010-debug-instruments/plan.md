# Debugging and instruments: interrupts, I2C, SPI, debugger and digital instruments — plan

Decision record: [ADR 0017](../../docs/decisions/0017-debugger-buses-instruments.md).

## Modules

| Module | Role |
|---|---|
| `src/circuits/mcu/` (`interp.ts`, `parser.ts`, `lexer.ts`, `avr-board.ts`) | Interrupts (`attachInterrupt`, `detachInterrupt`, `interrupts`, `noInterrupts`, `volatile`, `digitalPinToInterrupt`) evaluated at statement boundaries and inside `delay`; `Wire`, `SPI` and `LiquidCrystal_I2C` classes; statement wrappers for the debugger (breakpoints by line, conditions compiled in that line's scope, step, pause, variable snapshot); compile and runtime errors for handlers, bad interrupt numbers and bus use before `begin`. For a `.hex`, the avr8js TWI peripheral records the transactions. |
| `src/circuits/sim/engine.ts` | Run loop: freezes the whole circuit while the debugger holds the program; interrupt wiring to D2 and D3 through the netlist; I2C transactions with bus time and the synthesized SDA and SCL waveform; devices on the bus matched by nets; bit-banged SPI edges on D13, D11 and D12; peripherals and instruments fed from pin edges. |
| `src/circuits/sim/instruments.ts` | Logic analyser, pattern generator, frequency counter, I2C analyser, SPI analyser, and the I2C devices (port expander, I2C LCD backpack on the 1.3.0 HD44780 model). |
| `src/circuits/sim/circuit.ts`, `transient.ts` | Builder for the motor with encoder (winding, quadrature outputs with pull-ups), expander pins (weak pull-up or sink, open-drain INT), pattern-generator outputs, voltmeter and ammeter elements. |
| `src/circuits/ui/code-panel.ts`, `workspace.ts`, `circuits.css` | "⏯ Depurar" toolbar button, breakpoint gutter and rows with conditions, Continue / Pause / Step, status line, variable table, current-line highlight; inspector panels of the instruments (traces, readouts, bus logs); the code drawer keeps its fixed rows at full size and the debugger panel scrolls. |
| `src/circuits/catalog.ts`, `variants.ts`, `model.ts` | The ten new part types (pins, bodies, defaults, search tags), the palette groups "ics", "actuators" and "instruments", and the variants (expander chip and address pins, LCD size and address, gearbox ratio and encoder pulses). |
| `src/circuits/ui/draw.ts`, `schematic.ts` | 2D drawings and schematic symbols of the ten parts. |
| `src/circuit3d/models/parts17.ts` (with `index.ts`) | Own procedural 3D models of the ten parts. |
| `src/circuits/pcb/footprints.ts` | Footprints for the expander, the I2C LCD and the encoder motor; none for the bench instruments. |
| `src/circuits/i18n.ts`, `src/theme/` | ES/EN names, pin labels, debugger texts and errors; the colours of the new drawings from tokens. |
| `src/circuits/examples.ts` | Six examples: interrupt counter, encoder motor rpm, I2C LCD, I2C expander, SPI shift register, logic analyser and pattern generator. |

## Tests

- `tests/unit/debug17.test.ts` (21 tests) — interrupt modes and `detachInterrupt` / `noInterrupts`, handler checks, `Wire` status codes, expander, LCD backpack, bus use before `begin`, SPI into a 74HC595 in both bit orders, debugger breakpoints, conditions, locals and step, instruments, encoder motor, the six examples, names, footprints, save and reopen.
- `e2e/debug17.spec.ts` (4 tests) — interrupt and debugger flow in the UI, I2C LCD, expander, SPI shift register and encoder motor, instrument panels, the ten parts in 2D, schematic, 3D and PCB (light and night, screenshots m01–m15) with variants saved and reopened and timing.
