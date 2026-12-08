---
status: accepted
date: 2026-12-07
---

# ATtiny85 evaluation: feasible on avr8js, part not shipped in 1.3.0

## Context and Problem Statement

P-403 asked to evaluate another AVR on avr8js, for example the ATtiny85 (8 pins, 8 KB flash), and to document the result if it is not viable. avr8js (MIT) implements the AVR CPU and peripherals with configurable register maps; its presets target the ATmega328P.

## Considered Options

* Ship an "8-pin AVR" part in 1.3.0 running user `.hex` files on avr8js
* Ship it with the sketch interpreter
* Record the evaluation and defer the part to P-302

## Evaluation

A spike (`tests/unit/attiny85-spike.test.ts`) runs hand-assembled programs on the avr8js core with the ATtiny85 data-space map (PORTB at 0x36/0x37/0x38; Timer0 at TCCR0A 0x4A, TCCR0B 0x53, TCNT0 0x52, TIMSK 0x59, TIFR 0x58; one-word interrupt vectors, overflow at vector 5). Both pass: a busy-loop blink on PB0 with the expected period (65 536 × 4 cycles per half period at 8 MHz) and a Timer0 overflow interrupt every 256 × 64 cycles. The core is therefore usable.

What is missing for a useful part:

* **Programs.** There is no compiler in the browser (ADR 0005, `docs/FIRMWARE-COMPILE.md`), so users would need a ready `.hex` built for this chip; the sketch interpreter models the EV-1 pin set (D0–D13, A0–A5) and its timers, not PB0–PB5.
* **Peripherals.** avr8js has no USI (the chip's serial interface), no Timer1 with its PLL clock, and no ADC with this chip's multiplexer; the common sketches for it use them.
* **Pins.** The board pin model assumes the EV-1 supply and ground pins; an 8-pin chip on a breadboard needs a pin model powered from its own VCC and GND pins.

## Decision Outcome

Chosen option: **record the evaluation and defer the part to P-302** (other boards). The register map and the spike stay in the test suite as the starting point.

### Consequences

* Good, because 1.3.0 does not ship a part that cannot run the programs users would expect.
* Bad, because there is no second microcontroller in 1.3.0.
* Neutral, because the work becomes viable with the optional toolchain (P-301) or with USI/Timer1 support upstream or in an own peripheral.
