# STATUS

Living snapshot of the repository. Rewrite the current-state sections when they change. Do not append a diary here. Last reviewed: **2026-12-07** (1.5.0 on `development`: basic PCB editor with Gerber and Excellon export).

## Product focus (since 2026-12-07)

Elecvocad is a **circuit simulator with the EV-1 board and a 3D view**. Circuits are the product; 3D serves the circuits.

- **Phase A (done, on `main`):** the app opens in Circuit mode; on a first run (nothing saved) it loads the Blink example on the EV-1 and starts the simulation. Phase A reduced the 3D catalogue to box, cylinder and text; 1.4.0 (P-404, ADR 0014) brings the other thirteen shapes back with box and cylinder first, and old projects always kept loading. README, tagline, `package.json` description and `llms.txt` present the circuit-simulator focus; README screenshots lead with the circuit, the multimeter and blocks (none with loose primitives). `check:compliance` accepts commits authored by GitHub (noreply identities, web or connector uploads) and by `github-actions[bot]`, and still rejects personal names with private e-mails.
- **Phase B (done, on `main`):** a 3D view of the circuit generated from the same circuit document (`src/circuit3d/`), with procedural three.js models (no third-party assets) of the EV-1, breadboard, LED (glows in 3D when lit in the simulation), resistors with color bands, push button, potentiometer, servo, batteries, diode, RGB LED and wires (other parts as simple blocks); a 2D/3D toggle (V) in Circuit mode; and a **"Generate case"** dialog for the EV-1 (posts for M3 screws, USB-C and power openings, optional lid) that exports STL. The case fit was corrected in 1.0.1. See ROADMAP P-111…P-113.

## Snapshot

| Item | State |
|---|---|
| Release | **1.5.0** on `development` (`main` still carries 1.0.2). Phased plan 1.1.0–1.11.0 in `ROADMAP.md` (P-401…P-411); each phase goes work branch → `development` with checks, build, full Playwright and CI green. See `CHANGELOG.md`. |
| Public remote | Public GitHub repository with `main` (release line) and `development` (integration). Never `git push --all`; other local branches are work in progress. |
| App version | `1.5.0` in `package.json`, `package-lock.json` and `src/config.ts` |
| License | Apache-2.0, NOTICE holder "The Elecvocad Authors" |
| CI | `.github/workflows/ci.yml`: `npm run check`, CSG performance smoke, build, Playwright e2e (Chromium) |
| Demo | `.github/workflows/pages.yml` deploys `main` to GitHub Pages (`BASE_PATH=/<repo>/`) once Pages is enabled with source "GitHub Actions"; Pages is not enabled yet, so that workflow fails |

## What works on `development`

**3D editor.** Catalogue: all sixteen shapes again since 1.4.0 (box and cylinder first; sphere, cone, pyramid, wedge, roof, half sphere, torus, tube, paraboloid, polygon, star, heart, parametric gear, text; ADR 0014) and five 3D examples (house, rocket, key ring, pair of gears, snowman; [specs/007-3d-shapes](specs/007-3d-shapes/spec.md)). Workplane and ruler, gizmos, body-drag move, Alt+drag copy, solid/hole grouping with manifold CSG, align, mirror, repeat, notes, local library and "My parts", import STL/OBJ/SVG, export STL/OBJ/glTF/SVG, view cube, real 3D catalogue thumbnails, sectioned inspector, Spanish/English UI (Spanish by default; globe language picker in the header, remembered in the browser). 155 criteria: 132 met, 18 partial, 5 not met. See [specs/001-3d-editor](specs/001-3d-editor/spec.md) and [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md).

**Circuits.** Mode switch, breadboards, EV-1, the 1.0 parts catalogue (including multimeter, temperature sensor and DC motor), DC simulation and alerts, interpreter + `.hex` (avr8js), Blockly (blocks / blocks + text / text), serial monitor and plotter, twenty-three examples and five starter tutorials (examples also reachable from the Circuits tab of the 3D catalogue), `.ino` and CSV export, brand gate. See [specs/002-circuits](specs/002-circuits/spec.md) and [docs/ACCEPTANCE-PHASE2.md](docs/ACCEPTANCE-PHASE2.md) (137 criteria: 99 automated, 37 manual/partial, 1 pending priority S).

**Time domain (1.1.0).** Circuits with a capacitor, inductor, NPN/PNP, N-MOSFET, signal generator or oscilloscope run in the time domain (own BDF2 + Newton solver, ADR 0010); others keep the 1.0 DC path unchanged. Two-channel oscilloscope with automatic vertical scale and manual time base; generator with sine/square/triangle. Part variants: resistor power rating, capacitor voltage rating, transistor package (TO-92/TO-220) and pin order, with rating alerts. Reference tests pin RC, RL, RLC, RC filter and transistor switching to analytic results with explicit tolerances. A typical circuit (blink + NPN + PWM + capacitor + scope) runs at ×1.0 with about 4 ms per frame. See [specs/004-transient-analysis](specs/004-transient-analysis/spec.md).

**Schematic and integrated circuits (1.2.0).** A third view, "Schematic", drawn from the netlist (own symbols, ground and supply symbols, orthogonal nets, SVG export, read only). Logic gate chips (AND, OR, NAND, NOR, XOR ×4; NOT ×6), 555 timer, operational amplifier, 595-type shift register in DIP packages; seven-segment display (common cathode/anode) and changeover relay (5 V/12 V coil). Digital devices react between solver steps with 1 ns settling steps so every board edge is seen (ADR 0011); `shiftOut`/`shiftIn` in the interpreter. Six examples. Measured: 555, op-amp, gates, relay and seven-segment examples at ×1.0 (worst frame ≤ 17 ms); the 595 example at ×0.95 with a 19 ms worst frame during `shiftOut` bursts. See [specs/005-schematic-and-ics](specs/005-schematic-and-ics/spec.md).

**LCD, sensors, several boards, plotter and tutorials (1.3.0).** Character LCD (16×2 / 20×4, blue or green backlight) with an own HD44780-type controller model and own 5×7 font, driven by `LiquidCrystal` in the interpreter or by a `.hex` through the real pins; ultrasonic distance sensor with exact `pulseIn()`; up to four EV-1 boards, each with its own program, clock and serial monitor, linked TX → RX at the sender's baud rate; serial plotter tab (up to six series, 300 lines). Peripherals are fed by pin edges mapped through the netlist at start (ADR 0012). Five starter tutorials with five steps and a goal checked by the simulation. ATtiny85 evaluated on the avr8js core (spike test passes) and deferred to P-302 (ADR 0013). Measured: LCD example 0.3 ms worst frame, ultrasonic 1.2 ms, two boards 2.3 ms, all at ×1.0. See [specs/006-lcd-boards-plotter](specs/006-lcd-boards-plotter/spec.md).

**PCB editor (1.5.0).** A fourth view, "PCB", built from the same circuit and saved in the project (optional `pcb` field, ADR 0015). Own through-hole footprints that follow the part variant (resistor pitch by power rating, transistor pinout and package, capacitor can, DIP rows 7.62 mm), EV-1 nets as a J1 header, drag on a 1.27 mm grid, rotate, tracks on two copper layers, ratsnest, simple DRC (clearance, width, edge, outside, overlap, unrouted, loose ends, shorts) and a ZIP with Gerber RS-274X and Excellon files. The exports are read back with `@tracespace/parser` (MIT, development only) in unit and e2e tests; no board maker has verified them. Measured: board + connectivity + DRC 0.3–1.3 ms median on the examples (shift register: 18 footprints, 53 pads), full redraw of the PCB example 1.2–1.4 ms. See [specs/008-pcb-editor](specs/008-pcb-editor/spec.md).

**Design system.** Taller de cobre is the default theme, with a night scheme and a light/night/system control; optional Clásico, Plano and Bloques palettes. Every colour (UI, 3D scene, circuits, Blockly, CodeMirror) comes from `src/theme/`; WCAG AA pairs are unit-tested. Self-hosted Inter and IBM Plex Mono (OFL-1.1). Official Muesca logo kit in `public/brand/`. See [specs/003-design-system](specs/003-design-system/spec.md), [docs/THEMING.md](docs/THEMING.md), [docs/BRANDING.md](docs/BRANDING.md).

**Compliance and hardening.** `npm run check` = typecheck + unit tests + licenses + compliance (brand words only in `README.md` / `README.es.md`, secrets, personal data, whole history) + `check:brand` + `check:theme`. Production builds use a CSP without `'unsafe-eval'`/`'unsafe-inline'` in `script-src` (only `'wasm-unsafe-eval'` for the CSG engine) and do not expose the `window.__elecvocad` / `window.__elecvocadCircuits` test hooks. gitleaks over the full history and the working tree is clean. CODE_OF_CONDUCT (Contributor Covenant 2.1) and SECURITY (GitHub private vulnerability reporting, 1.0.x supported) are in place.

## Pending for the 1.0.x line

1. Enable GitHub Pages (Settings → Pages, source: GitHub Actions) so the demo deploys from `main`; this is the founder's decision.
2. Re-capture the README screenshots in English if the English README should show an English UI (`scripts/capture-readme.mjs`); the current ones show the Spanish default.
3. Optional: a formal trademark search for the name and logo (SIC/USPTO/WIPO) if the project wants to register them; only a visual check was done.

## 1.1 backlog (not 1.0)

The phased plan is in `ROADMAP.md` (P-406 next: missing components). Still open from the original 1.1 list: notes on the circuit canvas (F2-US-22.1), large STL import (500k triangles in ≤ 10 s, F1-US-21.8), dedicated touch mode, CSG on a worker, formal fps measurements. After 1.0: micro:bit and ATtiny (P-302, see ADR 0013); optional avr-gcc WASM as a separate package (phase 2.2); 3D-shape codeblocks. Details and IDs: [ROADMAP.md](ROADMAP.md).

## Known issues

* Several F1 rows remain **partial** or **not met** (see `specs/001-3d-editor/tasks.md`); accepted for 1.0 and documented. Cruise (Could) is not planned.
* Large STL import takes on the order of half a minute at 500k triangles (F1-US-21.8 → 1.1).
* Only Chromium is covered by automated tests; Firefox and WebKit are untested (F2-US-19.3 cross-browser file check is manual).
* "New → Circuit" is not yet in the project dialog (F2-US-01.1); circuits open from the [3D design | Circuit] switch and from the catalogue's Circuits tab.
* Several boards: edges and serial bytes between boards are seen up to 50 µs late (1 ms with a `.hex` board); LCD and sensor pins are mapped at start, so rewiring needs a restart and levels from non-board sources do not reach them (ADR 0012).
* PCB export is checked by an independent parser, not by a board maker: users must review it before ordering. Through-hole only; no vias, pours, autorouter, SMD or bottom-side parts (P-410).
* Contact shadows auto-disable above 80 shapes; GPU cost on a real laptop with 200 shapes was not independently re-measured.
* The main JS chunk is about 1.7 MB (≈ 0.5 MB gzip); Blockly is a separate lazy chunk. Code splitting of the 3D editor is not done.
* Thumbnail rendering is paced on software rasterizers (SwiftShader) and paused while the circuit workspace is open.

## Next

1. P-406 (1.6.0): missing components (sensors, passives, semiconductors, 74HC logic, outputs and power), each with variants, 2D drawing, 3D model, footprint and example; may be split into minor versions.
2. Then P-407 … P-411 in order (`ROADMAP.md`).
