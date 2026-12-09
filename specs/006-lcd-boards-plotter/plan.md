# Character LCD, ultrasonic sensor, several boards, serial plotter and starter tutorials — plan

Decision records: [ADR 0012](../../docs/decisions/0012-timed-peripherals-and-boards.md) (timed peripherals, several boards), [ADR 0013](../../docs/decisions/0013-attiny85-evaluation.md) (ATtiny85).

## Modules

| Module | Role |
|---|---|
| `src/circuits/sim/hd44780.ts` | Own controller model: DDRAM (128), CGRAM (64), address counter, entry mode, display/cursor/blink, display shift, 4- and 8-bit bus with nibble pairing; `view()` gives the visible codes for the 16 × 2 or 20 × 4 panel. Own 5 × 7 font (`FONT`, `glyphRows`). |
| `src/circuits/sim/peripherals.ts` | Peripheral layer: `LcdPeriph` (latches on the falling edge of E, resets when the module loses supply), `SonarPeriph` (trigger pulse → scheduled echo; `levelAt()` for exact reads), `mapPins` (part pin → board pin on the same net), speed of sound and echo width. |
| `src/circuits/sim/engine.ts` | Several boards (`MAX_BOARDS` = 4): per-board clock, slices of 50 µs (1 ms with `.hex`), idle skip to the next wake-up or event; event queue processed in time order; serial links between boards (`linkSerial`, bytes timed by baud rate, bytes that arrive before `Serial.begin` dropped); pin edges forwarded to peripherals; analytic `pulseIn` on held pins; board pins that only reach peripheral inputs do not trigger a new solve. |
| `src/circuits/mcu/avr-board.ts` | `onEdge` at the exact cycle of a port write; `scheduleInput()` and `held` pins so the sensor echo lands at its cycle in the `.hex` path. |
| `src/circuits/mcu/interp.ts`, `parser.ts`, `lexer.ts` | `LiquidCrystal` type and object (`#include <LiquidCrystal.h>`), constructors, methods with the controller's delays; UTF-8 text. |
| `src/circuits/sim/circuit.ts` | LCD logic load, V0 input, backlight diode; sensor load and echo source; derived contrast, brightness, distance; required pins. |
| `src/circuits/catalog.ts`, `variants.ts`, `model.ts` | LCD (16 pins, sizes 16 × 2 / 20 × 4, backlight blue/green, reference HD44780) and ultrasonic sensor (4 pins, distance, temperature). |
| `src/circuits/ui/draw.ts` | 2D drawings: LCD glass with dot grid and lit dots, cursor; sensor with two transducers and the distance. |
| `src/circuit3d/models/display.ts` | 3D models: LCD module (board, bezel, glass with the text as a canvas texture), ultrasonic sensor. |
| `src/circuits/ui/plotter.ts` | `parsePlotLine`, `SerialPlotter` (series, 300 points, SVG render). |
| `src/circuits/ui/workspace.ts` | Per-board serial monitor and plotter, "Plotter" tab, inspector (size, backlight, distance slider, temperature), tutorials section and card, `fit()` leaves room for the card. |
| `src/circuits/tutorials.ts` | Five tutorials: circuit builder, ES/EN title, goal and steps, goal check run every frame. |
| `src/circuits/examples.ts` | Four examples: LCD, ultrasonic, two boards, plotter. |

## Tests

- `tests/unit/phase3.test.ts` — controller (init, instructions, CGRAM, 20 × 4, font), `LiquidCrystal` compile forms and example, wiring and supply, echo width, distance ±1 cm and live change, time-outs, two boards over serial, independent clocks, board limit, plotter parsing and buffer, `.hex` program writing to the LCD, scheduled inputs, the five tutorials.
- `tests/unit/attiny85-spike.test.ts` — ATtiny85 register map on the avr8js core: GPIO blink period and Timer0 overflow interrupt.
- `tests/unit/circuit3d.test.ts` — LCD module size by variant, glass colour by backlight, sensor transducers.
- `e2e/phase3.spec.ts` — LCD example (light, night, 3D, 20 × 4 variant kept after reload), ultrasonic with live slider and plotter, two boards with per-board monitors, plotter with two series, tutorials (draw the missing wire, goal, night, English).
