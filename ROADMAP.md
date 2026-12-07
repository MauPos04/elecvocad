# ROADMAP

Stable IDs. Do not renumber after other documents cite them. Status is one of: `planned`, `active`, `done`, `deferred`, `dropped`. Update this file when status or scope changes. Details live in `specs/` and `STATUS.md`. Criterion IDs (`F1-US-…`, `F2-US-…`) point to the acceptance tables in `docs/ACCEPTANCE.md` and `docs/ACCEPTANCE-PHASE2.md`.

## 1.0 public release

| ID | Item | Status | Notes |
|---|---|---|---|
| P-101 | 3D editor (core 1.0 behavior) | done | 152 criteria: 129 met, 18 partial, 5 not met (documented; see P-108). |
| P-102 | Circuits 1.0 (EV-1, breadboard, DC simulation, blocks, code, multimeter, temperature sensor, DC motor) | done | 104 criteria: 64 automated, 34 manual/partial, 6 moved to 1.1 (P-201…P-206). |
| P-103 | Taller de cobre design system | done | Default theme with night scheme; every colour in `src/theme/` (`npm run check:theme`); circuits read theme tokens. |
| P-104 | Official Muesca logo in `public/brand/` | done | Full kit (wordmark light/dark, icon, favicons, apple-touch); audited, see `docs/BRANDING.md`. |
| P-105 | Public documentation cleanup | done | Stale plans, acceptance headers, compliance, README screenshots and notices, `package.json` description, internal names removed. |
| P-106 | Circuit 1.0 leftovers | active | Done: Circuits entry in the 3D catalogue (open workspace + examples). Open, non-blocking: "New → Circuit" in the project dialog (F2-US-01.1), deep reopen comparison (F2-US-19.2), cross-browser file check (F2-US-19.3), wire-preview tooltip with net name, dedicated motor/RGB e2e. |
| P-107 | Release: CI, Pages workflow, hardening, secret scan, push only `main` | active | CI and Pages workflows, production CSP without `unsafe-eval`, test hooks hidden in production, gitleaks clean. Remaining: final independent QA on the exact release commit, then create the public repository and push `main` only (never `--all`). |
| P-108 | Accepted 1.0 gaps in the 3D acceptance table | deferred | Corner-handle scale, workplane-relative paste, per-face group colours, rotation angle overlay, formal fps numbers and similar partials — documented, not blocking. |

## Circuits refocus (post-1.0)

| ID | Item | Status | Notes |
|---|---|---|---|
| P-110 | Phase A: circuits-first app (opens in Circuit mode with Blink running), catalogue reduced to box / cylinder / text, circuit-simulator README, tagline, description and `llms.txt`, compliance check accepts GitHub and Actions authors | done | Branch `refocus/circuitos`. Old projects with hidden primitives still load. |
| P-111 | Phase B: 3D view of the circuit from the circuit document, procedural three.js models (EV-1, breadboard, LED that glows when lit in the simulation, resistor with color bands, push button, potentiometer, servo, 9 V battery, wires), 2D/3D toggle in Circuit mode | done | In `src/circuit3d/`. No third-party assets; models follow the same theme tokens. Acceptance criteria still to be written (Apollo). |
| P-112 | Phase B: "Generate case" button for the EV-1 that exports an STL enclosure | done | Reuses the box + cylinder-hole CSG and the STL exporter. |
| P-113 | Phase B: quick Argus smoke on every green milestone | planned | Short run, not a full QA. |

## 1.1

| ID | Item | Status | Notes |
|---|---|---|---|
| P-201 | Oscilloscope: waveform over time, Y autoscale and manual time base | planned | F2-US-13.1, F2-US-13.2 |
| P-202 | Serial plotter (graph numeric values from the serial monitor) | planned | F2-US-16.6 |
| P-203 | Schematic view generated from the netlist | planned | F2-US-20.3 |
| P-204 | LCD 16×2 / LiquidCrystal | planned | Not supported by the 1.0 interpreter; needs interpreter support or the later WASM toolchain |
| P-205 | Simulate two EV-1 boards at once, each with its own code | planned | F2-US-14.5 (priority S). Today only the first board runs; others show the `extraBoard` notice |
| P-206 | Notes on the circuit canvas (N / Shift+N) | planned | F2-US-22.1 (priority S). The model already has `notes`; the UI is missing |
| P-207 | Dedicated touch mode | planned | F1-US-18.6 |
| P-208 | CSG on a worker thread | planned | F1-US-25.3 |
| P-209 | Large STL import within the 10 s target (500k triangles) | planned | F1-US-21.8; today about half a minute at 500k triangles |
| P-210 | Formal performance measurements on a reference machine | planned | F1-US-13.6, 19.8, 25.1, 25.2 |

## Later

| ID | Item | Status | Notes |
|---|---|---|---|
| P-301 | Optional avr-gcc WASM toolchain as a **separate** package | planned | Phase 2.2, only on user request, license review required (`docs/FIRMWARE-COMPILE.md`, ADR 0005) |
| P-302 | micro:bit, ATtiny and other boards | planned | After 1.0 |
| P-303 | 3D-shape codeblocks | planned | Later product phase; distinct from the circuits Blockly editor that ships in 1.0 |
| P-304 | Cruise-to-face (F1-US-28) | deferred | Could; not scheduled |
| P-305 | Accounts, cloud, classrooms, galleries, physics simulation | dropped | Out of scope until a later explicit decision |
| P-306 | Ultrasonic sensor, simulation worker (if F2-US-23.2 stops holding on the main thread), AC/transients, breakpoint debugger, 3D assemblies, lessons | planned | Ideas carried over from the circuits plan; not scheduled |

## Next (for agents)

1. Acceptance criteria and the Argus smoke for phase B (P-111 notes, P-113), then the rest.
2. Suggested 1.1 order, unless `STATUS.md` says otherwise: P-206 → P-205 → P-202 → P-201 → P-203 → P-209, with P-106 leftovers as small fill-in tasks.
