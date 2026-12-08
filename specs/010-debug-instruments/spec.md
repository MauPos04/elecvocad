# Debugging and instruments: interrupts, I2C, SPI, debugger and digital instruments — specification

**Feature:** 010-debug-instruments  
**Release:** 1.7.0 (ROADMAP P-407)  
**Detailed criteria:** [docs/ACCEPTANCE-PHASE2.md](../../docs/ACCEPTANCE-PHASE2.md) rows F2-US-34.x … F2-US-38.x.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decision:** [ADR 0017](../../docs/decisions/0017-debugger-buses-instruments.md).

## Why

A learner who has a working blink soon needs three things the simulator did not give: to see **why** a sketch does what it does (stop it, look at the variables, go one line at a time), to read **fast signals** (a bus, a 500 Hz square wave, a pulse train from a sensor) without guessing, and to use the usual building blocks of a small project: a push button that must not be missed (interrupt), a character LCD or a port expander on two wires (I2C), a shift register on a fast bus (SPI), a motor that reports its speed (encoder). Each of these has to behave like the real thing where it matters to a beginner and stay simple elsewhere.

## In scope

Every new part has Spanish and English names and pin labels, a 2D drawing, a schematic symbol, its own procedural 3D model, a footprint for the PCB view where it is a board part (the bench instruments are off-board and have none), save and reopen, and at least one example.

### Interpreter

- **Interrupts:** `attachInterrupt(digitalPinToInterrupt(pin), fn, mode)`, `detachInterrupt`, `interrupts()`, `noInterrupts()` and `volatile`. Only INT0 and INT1 (D2 and D3) exist, as on the EV-1; modes `LOW`, `CHANGE`, `RISING` and `FALLING`; INT0 is served first. A handler must be a `void` function without parameters (compile error otherwise). `digitalPinToInterrupt(7)` is −1 and `attachInterrupt` with it stops with the runtime error "badInterrupt". A press during `noInterrupts()` runs when `interrupts()` is called. Handlers run at statement boundaries and **inside `delay()`**, so a press shorter than the loop delay is still counted; entry costs about 3 µs of simulated time.
- **I2C (`Wire`):** `begin`, `beginTransmission`, `write`, `endTransmission` (0 ok, 2 NACK on the address, 3 NACK on data, 4 other), `requestFrom`, `available`, `read`; a 32-byte buffer. Calling `Wire` before `begin` is a runtime error. The bus is wired to A4 (SDA) and A5 (SCL).
- **SPI:** `begin`, `beginTransaction(SPISettings(clock, MSBFIRST | LSBFIRST, SPI_MODE0 … SPI_MODE3))`, `transfer`, `endTransaction`, `setBitOrder`, `setDataMode`, `setClockDivider`. Calling `SPI` before `begin` is a runtime error. Clock on D13, MOSI on D11, MISO on D12.
- **`LiquidCrystal_I2C lcd(0x27 | 0x3F, cols, rows)`:** `init` / `begin`, `backlight` / `noBacklight` and the usual LCD methods. The backpack bit map is P0 = RS, P1 = RW, P2 = E, P3 = backlight, P4–P7 = D4–D7; the backlight starts off.

### Debugger

- A toolbar button **"⏯ Depurar" / "Debug"** runs the sketch with the debugger. Breakpoints are set by clicking the editor gutter or by typing a line number, each with an optional condition (a C expression with the variables visible on that line). **Continue**, **Pause** and **Step** (one statement).
- A table of global and local variables with their type; a status line "Detenido en la línea N · punto de ruptura | paso a paso | pausa" (EN: "Stopped at line N · breakpoint | step | pause"). An invalid condition, or a line without a statement, is reported on the breakpoint row and the breakpoint is not armed.
- The whole circuit freezes while the program is stopped: the simulated time stops, so LEDs, buses and instruments hold their state.
- Only for sketches in the interpreter. A `.hex` program cannot be debugged line by line.

### Instruments

All instruments are parts with a panel in the inspector, drawn in 2D, in the schematic and in 3D, with no footprint (off board).

- **Logic analyser:** 8 channels, 2 V threshold, 1 MΩ inputs, time per division from 10 µs to 100 ms.
- **Pattern generator:** up to 64 hex bytes, 1–5000 steps per second, high level of 5 V or 3.3 V, outputs of 50 Ω.
- **Frequency counter:** gate of 0.1, 1 or 10 s; frequency, period, duty cycle and count; reset button; it reads `tone()` within 0.1 %.
- **I2C analyser:** a log of time, R/W, address, bytes and ACK or NACK.
- **SPI analyser:** mode 0–3, framing by chip select, MOSI and MISO bytes.
- **Voltmeter** (10 MΩ input) and **ammeter** (0.05 Ω shunt), two-pin parts to place in the circuit.

### Ten new parts

8-bit I2C port expander (PCF8574 type; 8574 and 8574A, address pins A2–A0 giving 0x20–0x27 and 0x38–0x3F; quasi-bidirectional pins with a weak pull-up or a sink, open-drain INT on an input change); I2C character LCD (16 × 2 and 20 × 4, address 0x27 or 0x3F); motor with encoder (6 V, about 8000 rpm at the motor, 30 Ω winding, gearbox 1:20, 1:30, 1:48 or 1:100, encoder of 7, 11 or 20 pulses per motor revolution, quadrature A and B outputs with 10 kΩ pull-ups); and the seven instruments above. Footprints: expander (module header 1 × 13), I2C LCD (1 × 4 header) and encoder motor (1 × 6 header).

### Examples (six)

"Interrupción: contador con pulsador"; "Motor con encoder: rpm por interrupción" (low-side MOSFET with a flyback diode, potentiometer on A0); "LCD I2C: hola y segundos" (with the I2C analyser); "Expansor I2C: LED y pulsador"; "SPI: registro de desplazamiento" (74HC595 on SCK and MOSI with the SPI analyser); "Analizador lógico y generador de patrones" (no board; the counter reads 500 Hz; an LED with ammeter and voltmeter).

## Acceptance

- **F2-US-34** (interrupts). WHEN a push button on D2 or D3 has an interrupt attached THE SYSTEM SHALL run the handler once per FALLING, once per RISING and twice per CHANGE press, independently of what `loop()` is doing and also during `delay()`; `detachInterrupt` SHALL stop the counting, a press during `noInterrupts()` SHALL be served when `interrupts()` is called, `digitalPinToInterrupt` SHALL map D2 to 0 and D3 to 1, and a handler that is not a `void` function without parameters SHALL be a compile error.
- **F2-US-35** (I2C, SPI and bus parts). THE SYSTEM SHALL carry `Wire` transactions to the devices whose SDA and SCL nets match A4 and A5, with status 0 on ACK, 2 on a wrong address and 0 bytes from `requestFrom` on a NACK; the expander SHALL sink an LED on a 0 bit, read a button on a 1 bit, answer at the address its pins set and pull INT low on an input change; the I2C LCD SHALL print text and follow `backlight()` / `noBacklight()`; `Wire` and `SPI` calls before `begin()` SHALL stop with a clear error; SPI SHALL shift a 74HC595 MSB first and LSB first and the SPI analyser SHALL decode MOSI and MISO.
- **F2-US-36** (debugger). WHEN a conditional breakpoint is reached THE SYSTEM SHALL stop before its line, show the global and local variables and freeze the simulated time; Step SHALL run exactly one statement; an invalid condition or a line without a statement SHALL be reported and not armed; without the debugger the program SHALL run at full speed; breakpoints inside an interrupt handler SHALL be ignored.
- **F2-US-37** (digital instruments and meters). THE SYSTEM SHALL step the pattern generator through its bytes, record the logic-analyser edges, read the frequency counter within 0.1 % of `tone()`, and read a divider with the voltmeter (10 MΩ) and the ammeter (0.05 Ω); the I2C analyser SHALL log the writes of the LCD example to 0x27 with ACK.
- **F2-US-38** (new parts complete, examples, save and open). The encoder motor SHALL emit pulses at ppr × motor rpm and the example SHALL read an rpm close to the theory; the six examples SHALL compile and run without alerts; the ten parts SHALL have ES/EN names, 2D drawing, 3D model, schematic symbol and (board parts) a footprint; projects with the new parts and variants SHALL survive save and open and projects saved with 1.6.0 SHALL open unchanged.

## Not modelled (left out on purpose)

- Hardware SPI for `.hex` programs (the interpreter's SPI is bit-banged on the pins so that every edge is real; the SPI peripheral of a `.hex` is not modelled). A `.hex` that bit-bangs SPI on the pins works with every part.
- A logic-analyser or I2C-analyser waveform for I2C from a `.hex` (it records the transactions only, through the avr8js TWI peripheral).
- Switch bounce.
- I2C clock stretching, 10-bit addresses and slave mode (`Wire.onReceive`, `Wire.onRequest`).
- Breakpoints inside interrupt handlers and inside functions called from expressions are ignored.
- The debugger is not available for `.hex` programs.
- Watchpoints (stop when a variable changes).

## Simplifications

- I2C is modelled per transaction (see ADR 0017): the bus time is ((1 + n) × 9 + 3) / 100 kHz for n data bytes, and the waveform shown to probes is synthesized from it. Devices are matched by the nets of SDA = A4 and SCL = A5.
- Interrupts are evaluated at statement boundaries and inside `delay()` (which is cut at the next known pin change); there is no latency jitter and no nesting.
- The encoder motor has no inertia or back-EMF model beyond the 1.6.0 motors; its pulse rate follows the speed set by the voltage.
