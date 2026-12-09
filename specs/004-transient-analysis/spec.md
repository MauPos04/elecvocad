# Time-domain simulation — specification

**Feature:** 004-transient-analysis  
**Release:** 1.1.0 (ROADMAP P-401, includes P-201 oscilloscope)  
**Status:** Implemented on `feature/v1.1.0-transient`, integrated into `development`.  
**Detailed criteria:** [docs/ACCEPTANCE-PHASE2.md](../../docs/ACCEPTANCE-PHASE2.md) rows F2-US-13.1, F2-US-13.2 and F2-US-26.x.

## Why

The 1.0 simulator only solves DC operating points (PWM is averaged). Capacitors, coils and transistors are the next thing a learner meets after LEDs and resistors, and their behaviour only makes sense over time: an RC charges, an RLC rings, a transistor switches a load. An oscilloscope turns those curves into something to look at.

## In scope

- Time-domain (transient) analysis in `src/circuits/sim/`, used **only** when a circuit contains a time-domain part. Circuits without them keep the 1.0 DC path bit for bit.
- New parts: capacitor (ceramic below 1 µF, electrolytic from 1 µF with polarity), inductor, NPN and PNP bipolar transistors, N-channel MOSFET, signal generator (sine / square / triangle, frequency, amplitude, offset), two-channel oscilloscope.
- Oscilloscope: CH1, CH2 and optional GND; 10 × 8 divisions; vertical scale chosen automatically per channel (1-2-5 steps, 0 V on the centre line); manual time base 10 µs/div … 1 s/div; automatic trigger on a CH1 rising edge, free-running when there is no edge.
- Four examples: RC charge driven by an EV-1 pin, transistor as a switch, RC filter with an AC signal, RLC ringing.
- **Part variants (F2-US-27).** Real parts come in several ratings and packages, and that changes both their limits and their size: resistors have a power rating (⅛, ¼, ½, 1, 2 W) that sets body size and lead span; capacitors have a voltage rating (6.3 V … 400 V) and electrolytic cans grow with C·V; NPN, PNP and N-MOSFET come in TO-92 (small signal) or TO-220 (power) with their own current and power limits, and a selectable pin order (EBC / CBE / BCE, GDS / SGD) because it differs between manufacturers. Sizes and limits are generic typical values in `src/circuits/variants.ts`. Old projects keep ¼ W, 25 V, TO-92 EBC and TO-220 GDS.
- Every new part has Spanish and English names and help, a 2D drawing, a 3D model, inspector fields with SI prefixes (`10u`, `4,7 µF`, `100n`), save/open in the project file.

## Acceptance (WHEN / THE SYSTEM SHALL)

- **F2-US-26.1** WHEN a 5 V step charges 1 kΩ + 1 µF, THE SYSTEM SHALL give v(τ), v(3τ), v(5τ) within 0.5 % of 5·(1 − e^(−t/τ)).
- **F2-US-26.2** WHEN a 5 V step drives 100 Ω + 10 mH, THE SYSTEM SHALL give i(τ), i(4τ) within 0.5 % of theory.
- **F2-US-26.3** WHEN a series RLC (10 Ω, 10 mH, 1 µF) is stepped, THE SYSTEM SHALL ring with a period within 1 % and a peak-to-peak decay within 3 % of the analytic solution.
- **F2-US-26.4** WHEN a 1 V sine at the cut-off frequency feeds an RC low-pass, THE SYSTEM SHALL give gain 0.707 ± 2 % and phase −45° ± 2°.
- **F2-US-26.5** WHEN an NPN base is driven to 5 V through 1 kΩ, THE SYSTEM SHALL saturate it (Vce < 0.2 V) and light the collector LED; at 0 V the collector current SHALL be < 1 µA. In the active region Ic/Ib SHALL be β within 5 %. PNP and N-MOSFET switch the same way.
- **F2-US-26.6** WHEN a circuit has no time-domain part, THE SYSTEM SHALL produce the same results as 1.0 (DC path unchanged).
- **F2-US-26.7** WHEN the simulation runs a typical time-domain circuit (EV-1 blink + NPN + PWM + capacitor + oscilloscope), THE SYSTEM SHALL keep real time (×1.0) with a mean frame cost below 16 ms; if a circuit is too heavy, it SHALL slow the simulated clock (shown as ×0.5 etc.) rather than freeze the UI.
- **F2-US-13.1** WHEN the oscilloscope is connected and the simulation runs, THE SYSTEM SHALL draw two traces of 500 points each with an automatic vertical scale per channel.
- **F2-US-13.2** WHEN the user changes the time base while simulating, THE SYSTEM SHALL apply it live.

- **F2-US-27.1** WHEN a resistor dissipates more than its power rating (mean over a frame), THE SYSTEM SHALL warn and show the badge; 9 V on 100 Ω (0.81 W) SHALL warn as ¼ W and not as 1 W.
- **F2-US-27.2** WHEN a capacitor has more than its rated voltage across it, THE SYSTEM SHALL warn.
- **F2-US-27.3** WHEN a transistor exceeds the current or power limit of its package, THE SYSTEM SHALL warn; 1 A SHALL warn on TO-92 and not on TO-220.
- **F2-US-27.4** WHEN the user changes the power rating, the package or the pin order, THE SYSTEM SHALL redraw the part (2D and 3D) with its size and move the pins accordingly; the choice SHALL be saved with the project, and parts saved before 1.1 SHALL keep their pins.

## Simplifications (stated in the UI disclaimer and docs)

- Fixed-step integration (BDF2); no adaptive error control. Step ≤ 20 µs, smaller for fast generators, PWM and LC circuits.
- Bipolar transistors: Ebers–Moll transport model with generic parameters (Is = 1e-14 A, βR = 1, no capacitances, no Early effect). MOSFET: square-law model with Vth (default 2 V), k = 0.5 A/V², λ = 0.01 V⁻¹, no body diode, no capacitances.
- LEDs and diodes keep the 1.0 piecewise-linear model.
- Capacitors are ideal (no ESR, leakage or voltage rating); an electrolytic warns when reverse-biased by more than 0.5 V. Inductors are ideal (no saturation, 1 mΩ in DC mode).
- The oscilloscope samples the simulated node voltages; it has no bandwidth limit, probe model or input impedance.
- Variant sizes and limits are generic typical values, not a specific manufacturer's part; temperature is not simulated (a part over its rating warns, it is not damaged).
- The generator is an ideal source with 50 Ω output resistance.
- Not a SPICE engine: no `.cir` import, no AC small-signal sweep, no noise analysis.

## Out of scope

AC sweep / Bode plots, SPICE netlists, manufacturer models, P-channel MOSFET, JFET, op-amps (P-402), adaptive time step.
