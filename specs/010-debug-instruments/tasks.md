# Debugging and instruments — tasks

Checkbox state is relative to `feature/v1.7.0-debug-instruments` (1.7.0, 2026-12-07).

- [x] Spec, plan and ADR 0017 (interpreter-level debugger, interrupts at statement boundaries, I2C at transaction level, bit-banged SPI, no new dependencies)
- [x] Interpreter: `attachInterrupt`, `detachInterrupt`, `interrupts`, `noInterrupts`, `volatile`, `digitalPinToInterrupt`; handlers inside `delay`; compile and runtime errors
- [x] Interpreter: `Wire` (status codes, 32-byte buffer) and `SPI` (settings, bit order, modes), errors before `begin`
- [x] `LiquidCrystal_I2C` with the backpack bit map
- [x] Debugger: statement wrappers, breakpoints by gutter or line, conditions in the line's scope, Continue / Pause / Step, variable table, status line, whole circuit frozen while stopped
- [x] I2C bus at transaction level with bus time and synthesized waveform; devices matched by nets of A4 and A5; avr8js TWI peripheral records `.hex` transactions
- [x] SPI bit-banged on D13, D11 and D12
- [x] Parts: 8-bit I2C port expander, I2C character LCD, motor with encoder
- [x] Instruments: logic analyser, pattern generator, frequency counter, I2C analyser, SPI analyser, voltmeter, ammeter
- [x] 2D drawings, schematic symbols, procedural 3D models, footprints for the board parts, ES/EN names, variants
- [x] Code drawer layout: fixed rows never shrink and the debugger panel scrolls
- [x] Six examples (interrupt counter, encoder motor, I2C LCD, I2C expander, SPI shift register, logic analyser and pattern generator)
- [x] Unit tests (`tests/unit/debug17.test.ts`, 21 tests) and e2e (`e2e/debug17.spec.ts`, 4 tests), screenshots m01–m15 in light and night, run times measured
- [x] Docs: acceptance rows F2-US-34 … F2-US-38, COMPLIANCE register, CHANGELOG, STATUS, ROADMAP, README (EN/ES), llms.txt, specs index
