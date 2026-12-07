# Changelog

Format based on Keep a Changelog. SemVer. Changes before 1.0.1 are in the git history.

## [1.2.0] - 2026-12-07
### Added
- Schematic view: a third view ("Schematic") next to 2D and 3D, generated from the circuit's connections. One symbol per part (breadboards are left out), ground and supply symbols, the other nets joined with orthogonal lines; it follows every change and can be exported as SVG. Read only; editing stays in 2D.
- Integrated circuits (new "Integrated circuits" group) in DIP packages that straddle the breadboard gap: AND, OR, NAND, NOR and XOR gates (×4, DIP-14), NOT inverters (×6, DIP-14), 555 timer (DIP-8), operational amplifier (DIP-8) and a 595-type shift register (DIP-16). Generic names; the usual family number (74HC08, 555, 74HC595 …) appears in the inspector as a reference.
- Seven-segment display (common cathode or common anode, LED colour) and a changeover relay (5 V or 12 V coil) with coil inductance, pull-in and drop-out.
- `shiftOut()`, `shiftIn()`, `MSBFIRST` and `LSBFIRST` in the sketch interpreter.
- Six examples: 555 blinker, non-inverting op-amp amplifier on the oscilloscope, shift register counting on eight LEDs, seven-segment counter, relay driven by a transistor with a flyback diode, AND gate truth table with two switches.
- 2D drawings and 3D models of the new parts; the seven-segment display lights its segments in both views.

### Fixed
- Time-domain solver: changing the step size in the middle of a run now rebuilds the matrix (it kept the capacitor and inductor conductances of the previous step). It did not affect 1.1.0 circuits, which never changed the step during a run.

### Known simplifications
- Logic chips: one threshold at half the supply, outputs with a fixed 50 Ω resistance and about 1 ns delay per settling pass; no setup, hold or propagation times. The op-amp has no slew rate or bandwidth limit and its output current does not flow through its supply pins. Relay contacts do not bounce. The schematic keeps the breadboard arrangement and its lines may cross. Details in `specs/005-schematic-and-ics/spec.md`.

## [1.1.0] - 2026-12-07
### Added
- Time-domain (transient) simulation for circuits that contain a capacitor, inductor, transistor, signal generator or oscilloscope: own modified-nodal-analysis solver with BDF2 integration and Newton–Raphson (ADR 0010). Circuits without these parts keep the 1.0 DC path and the same results.
- New parts with Spanish/English names, 2D drawing, 3D model, inspector and save/open: capacitor (ceramic below 1 µF, electrolytic with polarity from 1 µF), inductor, NPN and PNP transistors, N-channel MOSFET (new "Semiconductors" group), signal generator (sine, square, triangle; frequency, amplitude and offset editable while simulating) and a two-channel oscilloscope (automatic vertical scale per channel, manual time base 10 µs/div–1 s/div, rising-edge trigger on CH1).
- Part variants: resistors have a power rating (⅛–2 W) that sets their size and lead span; capacitors a voltage rating (6.3–400 V), with electrolytic cans sized by capacitance × voltage; NPN, PNP and N-MOSFET a package (TO-92 small signal or TO-220 power, with their own current and power limits) and a pin order (EBC/CBE/BCE, GDS/SGD), because real parts differ between manufacturers. Alerts when a resistor or transistor exceeds its power rating or a capacitor its voltage rating. Projects saved before keep ¼ W, 25 V and the previous pin order.
- Value fields accept SI prefixes (`10u`, `4,7 µF`, `100n`, `1 kHz`).
- Four examples: RC charge, transistor as a switch, RC filter with an AC signal, RLC ringing.
- EV-1 pins drive time-domain circuits with real waveforms (PWM, `tone`, servo pulses).
- Alerts for a reverse-biased electrolytic capacitor and for transistor overcurrent.
- Reference tests with explicit tolerances: RC and RL (±0.5 %), RLC period (±1 %) and decay (±3 %), RC filter gain (±2 %) and phase (±2°), NPN/PNP/MOSFET switching, β in the active region (±5 %).

### Changed
- The simulation disclaimer now says "DC, time domain and digital".
- The status bar says "1 alert" / "1 aviso" in the singular.

### Known simplifications
- Variant sizes and limits are generic typical values, not a specific part; heating is not simulated (over-rating warns, it does not damage the part).
- Fixed step (≤ 20 µs, smaller for fast sources and LC circuits), no adaptive error control. Generic transistor and MOSFET parameters, ideal capacitors and inductors, LEDs and diodes with the 1.0 piecewise-linear model. Not a SPICE engine. Details in `specs/004-transient-analysis/spec.md`.

## [1.0.2] - 2026-12-07
### Changed
- `README.md` is now in English and `README.es.md` holds the Spanish version; both link to each other and keep the non-affiliation and trademark notices. They now describe the 3D view of the circuit and the EV-1 "Generate case" dialog, which were already in the app.
- Language picker: a globe icon and the full language names ("Español" / "English") with a bilingual label (*Idioma / Language*), in both Circuit and 3D design modes. Spanish stays the default and the choice is remembered after a reload.
- `check:compliance` also allows the reference-product notice in `README.es.md` (exact file name only); nothing else changed in the check.

### Fixed
- Text that stayed in Spanish with English selected: the Perspective/Orthographic button, the "(Supr)" key in the Delete tooltip, default names of new shapes and groups, the "Hola" text preset (now "Hello"), built-in theme names, terminal names in tooltips and alerts (anode, cathode, common, wiper, signal), the AA cell voltage, the simulation clock's decimal separator and the quotation marks in catalogue messages.
- Error messages in English when English is selected: opening a project file, importing STL/OBJ/SVG, loading a `.hex` file, unsupported default parameters in sketches, and missing projects or pieces.
- The example sketches (blink, traffic light, button, potentiometer, servo, melody and the empty sketch) have English comments and identifiers when English is selected.

## [1.0.1] - 2026-12-07
### Fixed
- EV-1 enclosure: the posts are wider than the board's mounting holes, so the board rests on them, and have a pilot hole for M3 screws.
- EV-1 enclosure: the USB-C and DC jack openings also have tolerance below the connector.
- EV-1 lid: header windows and the RESET hole line up once the lid is turned over, and the lip no longer hits the DC jack.
- EV-1 board: the mounting hole next to SCL overlapped the header; it moved to 5.08 mm from the connector edge.
