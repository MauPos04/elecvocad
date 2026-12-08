---
status: accepted
date: 2026-12-07
---

# Timed peripherals on pin edges, and several boards with their own clocks

## Context and Problem Statement

1.3.0 adds a character LCD, an ultrasonic distance sensor and up to four EV-1 boards in one circuit (ROADMAP P-403). The LCD latches four data bits on the falling edge of E, a few microseconds after the board sets them; the sensor answers a 10 µs trigger with an echo whose width (≈ 58 µs per cm) is the measurement. The circuit solver runs in steps of tens of microseconds (DC path: once per pin change; transient path: 20 µs), and solving the network on every one of the hundreds of bus edges per LCD command costs too much for real time. Several boards each need their own program and clock, and a serial line between them.

## Considered Options

* Solve the circuit on every pin edge and let the peripherals read node voltages
* A digital peripheral layer fed by the boards' pin edges, with pins mapped through the netlist at start
* Simulate the boards in lock-step at instruction level

## Decision Outcome

Chosen option: **a peripheral layer fed by pin edges** (`src/circuits/sim/peripherals.ts`) **and a board scheduler with per-board clocks** (`src/circuits/sim/engine.ts`).

* At start, each signal pin of an LCD or sensor is mapped to the board pin on the same net (`mapPins`, from the netlist). Pin changes reach the peripherals as edges with their exact time: from the interpreter when `digitalWrite` runs, from avr8js at the cycle of the port write (`AvrBoard.onEdge`).
* The LCD controller (own model, `hd44780.ts`) latches on the falling edge of E. The sensor schedules the start and end of the echo as events; the board reads the echo level from the event times (`levelAt`), and `pulseIn` on such a pin is computed exactly instead of stepped. In the `.hex` path the echo is a scheduled input that lands at its cycle.
* Supply and analog effects stay in the solver: the LCD's supply decides whether it works, V0 sets the contrast, the backlight is a diode; the sensor echo also drives its ECHO pin through a source. A board pin whose net only reaches peripheral logic inputs does not trigger a new solve.
* Several boards: one event queue; each board has its own time and advances in slices of 50 µs (1 ms when one of them runs a `.hex`), idling ahead to its next wake-up. A TX → RX wire between two boards is a serial link: bytes are queued with the sender's time plus 10 bit-times at its baud rate and are dropped if they arrive before the receiver opened its port.

### Consequences

* Good, because the bus timing is exact for one board, the LCD shows garbage or nothing when the program or the wiring is wrong, and the LCD example runs with about 0.3 ms per frame.
* Good, because the 1.0–1.2 single-board path is unchanged (its clock and stepping are the same) and old circuits give the same results.
* Bad, because a level driven by something other than a board (a switch, a chip) does not reach a peripheral input, and wiring changes need a restart: the mapping is fixed at start.
* Bad, because edges between boards are seen up to one slice late, and `pulseIn` on a pin driven by another board returns 0.
* Neutral, because a general event-driven digital engine (ADR 0011) could later replace the mapping when chips and peripherals need to share a bus.
