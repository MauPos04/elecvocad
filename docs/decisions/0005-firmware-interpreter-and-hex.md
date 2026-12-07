---
status: accepted
date: 2026-12-07
---

# Use a first-party interpreter plus avr8js .hex loading in 1.0


## Context and Problem Statement

Users need to run beginner sketches in the browser with no compile server and no paid backend, under the license policy in ADR 0001.

## Considered Options

* avr-gcc / avr-libc compiled to WebAssembly, downloaded on demand
* A first-party interpreter of a documented Arduino C/C++ subset
* Load a user-compiled `.hex` and emulate the ATmega328P with avr8js
* Remote compilation

## Decision Outcome

Chosen option: "First-party interpreter + `.hex` via avr8js for 1.0."

Remote compilation was rejected (backend, privacy, possible cost). avr-gcc WASM is technically viable but heavy (tens of megabytes) and GPL; it is planned as an **optional separate package** in phase 2.2, loaded only if the user asks, never linked into this Apache-2.0 bundle. The interpreter covers the documented subset (see `docs/FIRMWARE-COMPILE.md`); anything unsupported errors clearly. Blockly generates that same subset. avr8js (MIT) runs user `.hex` files for full AVR fidelity when the user compiles on their own machine.

### Consequences

* Good, because 1.0 stays small, offline, and permissively licensed, with Spanish line-numbered errors.
* Bad, because it is not full C++ and third-party libraries (other than the documented `Servo` support) do not run in the interpreter — only in a user-supplied `.hex`.

