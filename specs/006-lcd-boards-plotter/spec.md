# Character LCD, ultrasonic sensor, several boards, serial plotter and starter tutorials — specification

**Feature:** 006-lcd-boards-plotter  
**Release:** 1.3.0 (ROADMAP P-403, includes P-202 serial plotter, P-204 LCD, P-205 several boards)  
**Detailed criteria:** [docs/ACCEPTANCE-PHASE2.md](../../docs/ACCEPTANCE-PHASE2.md) rows F2-US-14.5, F2-US-16.6, F2-US-29, F2-US-30 and F2-US-31.  
**Plan:** [plan.md](plan.md) · **Tasks:** [tasks.md](tasks.md) · **Decisions:** [ADR 0012](../../docs/decisions/0012-timed-peripherals-and-boards.md), [ADR 0013](../../docs/decisions/0013-attiny85-evaluation.md).

## Why

The character LCD and the ultrasonic distance sensor are the first "real project" parts a learner wires to the board, and both depend on exact timing: the LCD latches a nibble on the falling edge of E, the sensor answers with a pulse whose width is the distance. Two boards talking over a serial line, and a plot of the numbers a sketch prints, are the next steps of the same projects. Newcomers also asked for short guided circuits to start with.

## In scope

- **Character LCD** (HD44780-type controller, own model): 16-pin module, 16 × 2 and 20 × 4 variants, blue or green backlight. 4-bit and 8-bit buses, the instruction set (clear, home, entry mode, display/cursor/blink, shift, function set, CGRAM/DDRAM addresses), eight custom glyphs, display shift, cursor and blink. Own 5 × 7 font (printable ASCII and the degree sign; unknown codes show a box). Contrast from the V0 voltage; backlight as an LED. Text shown in 2D and 3D.
- **`LiquidCrystal`** in the interpreter: 6, 7, 10 and 11-argument constructors; `begin`, `clear`, `home`, `setCursor`, `print`, `println`, `write`, `display`/`noDisplay`, `cursor`/`noCursor`, `blink`/`noBlink`, `scrollDisplayLeft`/`Right`, `leftToRight`/`rightToLeft`, `autoscroll`/`noAutoscroll`, `createChar`. It toggles the real pins with the controller's timing, so a miswired bus shows garbage or nothing, as on hardware. The `.hex` path (avr8js) drives the same LCD through the pin edges.
- **Ultrasonic distance sensor** (4 pins: VCC, TRIG, ECHO, GND): a TRIG pulse of at least 10 µs starts a measurement; ECHO goes high for the round trip of sound at the set distance (2–400 cm) and air temperature (speed of sound 331.3 + 0.606·T m/s); beyond the range it answers with a 38 ms time-out pulse. Distance slider in the inspector, live during the run. `pulseIn()` measures the pulse exactly.
- **Several boards at once** (up to four EV-1): each runs its own program (interpreter or `.hex`) with its own clock; a wire from TX (D1) of one board to RX (D0) of another carries the bytes at the sender's baud rate. Each board has its own serial monitor ("Monitor of: EV-1 #n").
- **Serial plotter**: a tab next to the serial monitor that draws the numbers of each printed line (plain, `label:value` or `label=value`, separated by spaces, commas, tabs or semicolons), up to six series over the last 300 lines, automatic vertical scale.
- **Five starter tutorials** (new "Starter tutorials" section in the side panel): first LED (draw the missing wire), push button, measuring with the multimeter, first program (blink), reading a button. Each opens a prepared circuit with a card of five steps and a goal that the simulation checks (for example "the LED is on", "the multimeter reads about 6 V", "the monitor says pressed").
- **ATtiny85 evaluation** (ADR 0013): run 8-pin AVR code on the avr8js core with the chip's register map; decide whether to ship the part.
- Examples: LCD greeting and seconds counter, ultrasonic distance on the serial monitor, two boards over serial, sine and cosine on the plotter.

## Acceptance

- **F2-US-29.1** The LCD controller SHALL execute the 4-bit initialisation and the instruction set: text on both lines, cursor addressing, clear, display shift, right-to-left entry, custom glyphs; R/W high SHALL be ignored (no reads). 20 × 4 rows 3 and 4 SHALL continue lines 1 and 2.
- **F2-US-29.2** `LiquidCrystal` SHALL drive the pins so the example shows «Hola, Elecvocad» and a seconds counter; without E wired or without supply the panel SHALL stay blank; wrong argument counts SHALL be compile errors.
- **F2-US-29.3** Size and backlight SHALL be chosen in the inspector, change the 2D drawing and the 3D model, and be saved; the 3D module SHALL show the text.
- **F2-US-30.1** The echo SHALL last 2·d / c (≈ 58 µs per cm at 20 °C); `pulseIn` in the example SHALL read the set distance within 1 cm and follow a change made during the run.
- **F2-US-30.2** Without a trigger `pulseIn` SHALL time out and return 0; out of range SHALL give the 38 ms pulse.
- **F2-US-14.5** Two to four boards SHALL each run their own program with their own clock; TX of one SHALL reach RX of the other at the configured baud rate; more than four boards SHALL raise a notice naming the limit.
- **F2-US-16.6** The plotter SHALL parse plain and labelled values, keep the last 300 lines per series, leave a gap when a series is missing, and draw one line per series.
- **F2-US-31** Five tutorials SHALL open from the side panel in Spanish and English with five steps each; the goal SHALL be reached only when the circuit does what the step asks.
- **F2-US-29.4** The 1.3.0 examples SHALL run at or near real time (×0.9 or better) on a desktop browser.

## Simplifications

- Pins of a part that are on the same net as a board pin are mapped to that pin when the simulation starts (ideal wire). A level driven by a source other than a board (a switch, another chip) does not reach the LCD bus or the sensor trigger. Rewiring during a run needs a restart.
- LCD: no busy flag and no reads (R/W high is ignored); writes are accepted at any speed. The font covers printable ASCII and the degree sign only.
- Ultrasonic: a single ideal target straight ahead; no beam angle, no surface, no multiple echoes; distance and temperature are set in the inspector.
- Several boards: board clocks advance in slices of 50 µs (1 ms when a `.hex` board is present); a byte or a pin edge between boards is therefore seen up to one slice late. Only TX → RX serial links between boards are modelled; `pulseIn` on a pin driven by another board returns 0.
- Plotter: no axis labels for time, no zoom, no export; values with units glued to the number (`23.5C`) are skipped.
- Tutorials check the result in the simulation, not the exact wiring path; they replace the current circuit (undo brings it back).
- ATtiny85: evaluated, not shipped (ADR 0013, ROADMAP P-302).
