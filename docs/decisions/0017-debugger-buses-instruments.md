---
status: accepted
date: 2026-12-07
---

# Debugger, interrupts and buses for 1.7.0: interpreter-level debugging, bit-banged SPI and transaction-level I2C

## Context and Problem Statement

P-407 asks for debugging (breakpoints, conditions, step, pause, variable values), digital instruments (logic analyser, pattern generator, counter, I2C and SPI analysers, voltmeter and ammeter) and the pieces of the interpreter they depend on: interrupts, I2C and SPI. It also takes from P-406 three parts that need them (the I2C port expander, the I2C character LCD and the motor with encoder). The rules still hold: no backend, no third-party code that is not on the licence list, no manufacturer models, and the app has to stay near real time in the browser. The EV-1 runs sketches in two ways, the own interpreter and a compiled `.hex` on avr8js (ADR 0005), and a design has to say what each path gets.

## Considered Options

* Cycle-accurate emulation of the I2C and SPI buses (every clock edge of the TWI and SPI peripherals) for both paths
* A GDB-type stub (remote debugging protocol) in front of the interpreter and avr8js
* Digital instruments as SPICE-level elements in the analog solver
* Interpreter-level debugger; interrupts at statement boundaries; I2C modelled per transaction; SPI bit-banged on the pins; instruments fed from pin edges; the avr8js TWI peripheral only records transactions for `.hex` programs

## Decision Outcome

Chosen option: **an interpreter-level debugger, interrupts evaluated at statement boundaries, I2C at transaction level with synthesized probe waveforms, SPI bit-banged on the pins, and instruments fed from pin edges.** No dependency is added.

* **Debugger.** The interpreter wraps each statement. A breakpoint is set by line, with an optional condition written in C and compiled in the scope of that line, so it sees the variables visible there. The program stops before the line, the whole circuit freezes while it is stopped (the simulated time stops, so LEDs, buses and instruments hold their state), and Continue, Pause and Step (one statement) resume it. The panel shows global and local variables with their type. An invalid condition or a line without a statement is reported on the breakpoint row and the breakpoint is not armed. Without the debugger the wrappers are not installed and the program runs at full speed. It is not available for `.hex` programs: avr8js has no source lines, and a debug-info path would need the compiler the project does not ship (ADR 0005).
* **Interrupts.** `attachInterrupt`, `detachInterrupt`, `interrupts`, `noInterrupts` and `volatile` in the interpreter. Only INT0 and INT1 exist (D2 and D3, as on the EV-1); modes `LOW`, `CHANGE`, `RISING` and `FALLING`; INT0 is served before INT1; entry takes about 3 µs of simulated time. They are evaluated at statement boundaries and inside `delay()`: a delay is chopped at the next known pin change, so a press shorter than the delay is still seen. A handler must be a `void` function without parameters (compile error otherwise); `digitalPinToInterrupt(7)` is −1 and attaching it stops with the runtime error "badInterrupt". A press during `noInterrupts()` is held and runs when `interrupts()` is called. Breakpoints inside handlers, and inside functions called from expressions, are ignored.
* **I2C.** The bus is modelled per transaction. A transaction of n data bytes takes ((1 + n) × 9 + 3) / 100 kHz of bus time (the address byte, the data bytes with their ACK bits, start and stop), and a waveform of SDA and SCL is synthesized from it for probes and for the analyser. Devices are matched by the nets of SDA = A4 and SCL = A5, so any wiring that reaches those nets works, and a device that is not wired does not answer. `Wire` offers `begin`, `beginTransmission`, `write`, `endTransmission` (0 ok, 2 NACK on the address, 3 NACK on data, 4 other), `requestFrom`, `available` and `read` with a 32-byte buffer; calling it before `begin` is a runtime error. `LiquidCrystal_I2C` drives the HD44780 model of 1.3.0 through the usual PCF8574 backpack map (P0 = RS, P1 = RW, P2 = E, P3 = backlight, P4–P7 = D4–D7; the backlight starts off). For `.hex` programs the avr8js TWI peripheral is used and only records the transactions for the analyser; no waveform is synthesized on that path.
* **SPI.** Bit-banged on D13 (SCK), D11 (MOSI) and D12 (MISO), so every pin edge is real and a shift register, a logic analyser or an SPI analyser on those pins sees the same signal as a `.hex` that drives them by hand. `beginTransaction(SPISettings(clock, order, mode))`, `transfer`, `endTransaction`, `setBitOrder`, `setDataMode` and `setClockDivider` exist; calling before `begin` is a runtime error. The hardware SPI peripheral of a `.hex` is not modelled.
* **Port expander (8574 and 8574A types).** Address pins A2–A0 give 0x20–0x27 or 0x38–0x3F. Quasi-bidirectional pins: writing 1 is a weak pull-up, writing 0 sinks; the INT output is open-drain and goes low on an input change.
* **Motor with encoder.** A 6 V motor of about 8000 rpm at the motor and a 30 Ω winding, gearbox 1:20, 1:30, 1:48 or 1:100, encoder of 7, 11 or 20 pulses per motor revolution, quadrature A and B outputs with 10 kΩ pull-ups. Speed follows the applied voltage as for the other motors; there is no inertia or back-EMF model.
* **Instruments.** The logic analyser (8 channels, 2 V threshold, 1 MΩ inputs, 10 µs to 100 ms per division), the pattern generator (up to 64 hex bytes, 1–5000 steps per second, 5 V or 3.3 V high level, 50 Ω outputs), the frequency counter (gate 0.1, 1 or 10 s; frequency, period, duty and count; it reads `tone()` within 0.1 %), the I2C analyser (time, R/W, address, bytes, ACK or NACK) and the SPI analyser (mode 0–3, chip-select framing, MOSI and MISO bytes) are fed from pin edges, as the 1.3.0 peripherals are (ADR 0012). The voltmeter (10 MΩ) and the ammeter (0.05 Ω shunt) are elements of the circuit. None has a footprint: they are off-board bench instruments.
* **Not modelled.** Hardware SPI for `.hex` programs; a waveform for I2C from a `.hex`; switch bounce; I2C clock stretching, 10-bit addresses and slave mode (`Wire.onReceive`, `Wire.onRequest`); watchpoints; the debugger for `.hex` programs.
* **Licences.** All models and APIs are own, written from published protocol descriptions. `Wire`, `SPI` and `LiquidCrystal_I2C` are the names of the common sketch API, implemented from scratch with no third-party library code; the PCF8574, 74HC595 and HD44780 names appear only as generic references. `AVRTWI` is part of `avr8js` (MIT, already a dependency).

### Consequences

* Good, because no dependency, licence or backend is added and projects saved with 1.6.0 open unchanged (the new parts and properties are optional).
* Good, because the debugger costs nothing when it is off and, being at statement level, can show variables and conditions in the language the learner wrote.
* Good, because bit-banged SPI and the pin-edge instruments share one signal path with the rest of the simulation; the same circuit works from the interpreter and from a `.hex` that bit-bangs.
* Good, because transaction-level I2C keeps the cost of a bus low (measured: the encoder example runs at about 0.43 × wall time per simulated second, the SPI 595 example at about 0.50 × and the logic-analyser example at about 0.08 ×, on a desktop).
* Bad, because the I2C waveform is synthesized and a `.hex` gets the transaction records only, no waveform.
* Bad, because the debugger does not cover `.hex` programs or breakpoints inside interrupt handlers.
* Neutral, because interrupts have no latency jitter and only two sources exist, as on the EV-1.
