---
status: accepted
date: 2026-12-07
---

# Board evaluation for 1.11.0: no micro:bit-type board and no Wi-Fi board

## Context and Problem Statement

P-411 asks to evaluate a micro:bit-type board and a Wi-Fi board, and to add them only if an emulator under a compatible licence exists. The EV-1 runs user programs through the own interpreter and user-supplied `.hex` files through avr8js (MIT). Any new board must run in the browser, without a server, with runtime dependencies under the allowed licences, without third-party firmware in the bundle and without copying any product's brand or assets.

## Considered Options

* micro:bit-type board (nRF51822 or nRF52833, Arm Cortex-M0 / M4, LED matrix, buttons, accelerometer, radio): QEMU's `microbit` machine; the MakeCode simulator (`pxt-microbit`, MIT); an own Cortex-M core
* An educational board on the RP2040 chip with `rp2040js` (MIT) instead
* Wi-Fi board (ESP32 or ESP8266): Espressif's QEMU fork; the `esp32-emu` package (labelled MIT, 2026); a hosted simulator

## Decision Outcome

Chosen option: **neither board is delivered in 1.11.0.** Recorded in ROADMAP as P-309 and P-310.

* **micro:bit-type.** QEMU, the only emulator of the nRF51/nRF52 chips found, is GPL-2.0, which the licence policy does not allow. The MakeCode simulator is MIT but runs MakeCode programs compiled to JavaScript, not firmware, and comes with that product's brand and artwork. Writing an own Cortex-M core and nRF peripherals (timers, GPIO tasks and events, radio) is a project of its own with no reference to check it against.
* **RP2040 alternative.** `rp2040js` (MIT) emulates the RP2040 chip and could carry an own educational board with user-supplied firmware (`.uf2`). It is a different chip from the micro:bit, its firmware would come from outside toolchains, and it is not scheduled; P-309 records it as the possible route.
* **Wi-Fi board.** Espressif's QEMU fork is GPL-2.0. `esp32-emu` is labelled MIT but bundles Espressif's proprietary ESP32 boot ROM (third-party firmware, redistributed under the uploader's reading of another repository's licence), needs cross-origin isolation for `SharedArrayBuffer` (headers that the static demo host cannot set) and bridges Wi-Fi over a WebSocket to a gateway, that is a server. Hosted simulators are proprietary services. A Wi-Fi board would also need network access that the no-server rule excludes.

### Consequences

* Good, because nothing with a doubtful licence, third-party firmware or a server enters the product.
* Bad, because learners who use those boards in class still need other tools.
* Neutral, because the evaluation is repeated if an emulator under an allowed licence appears (P-309, P-310).
