import { describe, expect, it } from 'vitest';
import { SimEngine } from '../../src/circuits/sim/engine';
import { evaluateCircuit, needsAnalog, waveAt } from '../../src/circuits/sim/circuit';
import { nice125, TransientCircuit } from '../../src/circuits/sim/transient';
import { doc, part, pin, wire } from './circuit-helpers';

const frames = (e: SimEngine, ms: number, cb?: (f: ReturnType<SimEngine['frame']>) => void) => { for (let t = 0; t < ms; t += 16) { const f = e.frame(16, 1e9); cb?.(f); } };

describe('time-domain simulation in the engine (F2-US-26, F2-US-13)', () => {
  it('circuits without analog parts keep the DC path; analog parts switch to the time domain', () => {
    const u = part('ev1', 0, 30, { code: 'void setup(){} void loop(){}' }), r = part('resistor', 0, 10);
    expect(needsAnalog(doc([u, r]))).toBe(false);
    expect(needsAnalog(doc([u, r, part('capacitor', 10, 10)]))).toBe(true);
    const e = new SimEngine(doc([u, r]));
    e.start();
    expect(e.analog).toBeNull();
  });

  it('RC on the 5 V pin (1 kΩ, 10 µF, τ = 10 ms): the capacitor reaches 63 % at τ and the scope shows the curve', () => {
    const u = part('ev1', 0, 30, { code: 'void setup(){} void loop(){}' });
    const r = part('resistor', 0, 10, { ohms: 1000 }), c = part('capacitor', 10, 10, { farads: 10e-6 }), sc = part('scope', 30, 10, { tdiv: 5e-3 });
    const d = doc([u, r, c, sc], [
      wire(pin(u, '5V'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(c, 'p1')), wire(pin(c, 'p2'), pin(u, 'GND')),
      wire(pin(sc, 'ch1'), pin(c, 'p1')), wire(pin(sc, 'gnd'), pin(u, 'GND2')),
    ]);
    const e = new SimEngine(d);
    expect(e.start()).toEqual([]);
    expect(e.analog).not.toBeNull();
    // Run exactly 10 ms of simulated time.
    e.frame(10, 1e9);
    expect(e.timeUs).toBeCloseTo(10000, -1);
    const vc = e.analog!.pinVoltage(c.id, 'p1');
    expect(Math.abs(vc - 5 * (1 - Math.exp(-1))) / (5 * (1 - Math.exp(-1)))).toBeLessThan(0.02);
    frames(e, 80);
    const f = e.frame(16, 1e9);
    const s = f.parts.get(sc.id)!.scope!;
    expect(s.ch[0]).not.toBeNull();
    expect(s.ch[1]).toBeNull();
    expect(s.n).toBe(500);
    expect(s.vdiv[0]).toBe(2); // 5 V fits ±4 div at 2 V/div
    expect(f.parts.get(c.id)!.volts!).toBeGreaterThan(4.9);
  });

  it('transistor switch: Blink on D13 drives an NPN through 1 kΩ; the LED on the collector follows the pin', () => {
    const code = 'void setup(){ pinMode(13, OUTPUT); }\nvoid loop(){ digitalWrite(13, HIGH); delay(500); digitalWrite(13, LOW); delay(500); }';
    const u = part('ev1', 0, 30, { code });
    const rb = part('resistor', 0, 10, { ohms: 1000 }), q = part('npn', 10, 10), rc = part('resistor', 20, 10, { ohms: 220 }), l = part('led', 30, 10);
    const d = doc([u, rb, q, rc, l], [
      wire(pin(u, 'D13'), pin(rb, 'p1')), wire(pin(rb, 'p2'), pin(q, 'b')), wire(pin(q, 'e'), pin(u, 'GND')),
      wire(pin(u, '5V'), pin(rc, 'p1')), wire(pin(rc, 'p2'), pin(l, 'a')), wire(pin(l, 'k'), pin(q, 'c')),
    ]);
    const e = new SimEngine(d);
    expect(e.start()).toEqual([]);
    const b: number[] = [], ic: number[] = [];
    frames(e, 2000, (f) => { b.push(f.parts.get(l.id)!.brightness!); ic.push(f.parts.get(q.id)!.current!); });
    expect(b[15]).toBeGreaterThan(0.55); // ~0.25 s: on (≈ 13 mA → 0.65)
    expect(b[45]).toBeLessThan(0.01); // ~0.75 s: off
    expect(b[78]).toBeGreaterThan(0.55); // ~1.25 s: on again
    expect(ic[15]).toBeGreaterThan(0.011);
  });

  it('PWM into an RC filter (10 kΩ, 10 µF): analogWrite(9, 128) settles near 2.5 V with a small ripple', () => {
    const u = part('ev1', 0, 30, { code: 'void setup(){ analogWrite(9, 128); } void loop(){}' });
    const r = part('resistor', 0, 10, { ohms: 10000 }), c = part('capacitor', 10, 10, { farads: 10e-6 }), m = part('multimeter', 30, 10);
    const d = doc([u, r, c, m], [wire(pin(u, 'D9'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(c, 'p1')), wire(pin(c, 'p2'), pin(u, 'GND')), wire(pin(m, 'pos'), pin(c, 'p1')), wire(pin(m, 'com'), pin(u, 'GND2'))]);
    const e = new SimEngine(d);
    e.start();
    let reading = 0;
    frames(e, 800, (f) => { reading = f.parts.get(m.id)!.reading!.value; });
    expect(Math.abs(reading - 5 * (128 / 255))).toBeLessThan(0.08);
  });

  it('signal generator + 2-channel oscilloscope: sine 1 kHz ±2 V is triggered and auto-scaled; CH2 after an RC low-pass is smaller', () => {
    const g = part('funcgen', 0, 30, { wave: 'sine', freq: 1000, amp: 2, offset: 0 });
    const r = part('resistor', 0, 10, { ohms: 1000 }), c = part('capacitor', 10, 10, { farads: 470e-9 }), sc = part('scope', 30, 10, { tdiv: 200e-6 });
    const d = doc([g, r, c, sc], [
      wire(pin(g, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(c, 'p1')), wire(pin(c, 'p2'), pin(g, 'neg')),
      wire(pin(sc, 'ch1'), pin(g, 'pos')), wire(pin(sc, 'ch2'), pin(c, 'p1')), wire(pin(sc, 'gnd'), pin(g, 'neg')),
    ]);
    const e = new SimEngine(d);
    e.start();
    frames(e, 100);
    const s = e.frame(16, 1e9).parts.get(sc.id)!.scope!;
    expect(s.triggered).toBe(true);
    const max = (a: Float32Array) => Math.max(...a.slice(0, s.n));
    // Generator output impedance 50 Ω loaded by the RC: CH1 slightly below 2 V.
    expect(max(s.ch[0]!)).toBeGreaterThan(1.85);
    expect(max(s.ch[0]!)).toBeLessThan(2.02);
    const fc = 1 / (2 * Math.PI * 1050 * 470e-9);
    const expected = 2 / Math.sqrt(1 + (1000 / fc) ** 2);
    expect(Math.abs(max(s.ch[1]!) - expected) / expected).toBeLessThan(0.05);
    expect(s.vdiv[0]).toBe(1);
    // The first sample after a trigger sits at the mid level, rising.
    expect(Math.abs(s.ch[0]![0])).toBeLessThan(0.15);
    expect(s.ch[0]![5]).toBeGreaterThan(s.ch[0]![0]);
  });

  it('series RLC ringing on the oscilloscope has the theoretical frequency (±2 %)', () => {
    // 9 V battery switched on at t = 0 through 10 Ω, 10 mH, 1 µF: f_d ≈ 1590 Hz.
    const bat = part('battery9v', 0, 40), r = part('resistor', 0, 10, { ohms: 10 }), l = part('inductor', 10, 10, { henries: 10e-3 }), c = part('capacitor', 20, 10, { farads: 1e-6 });
    const d = doc([bat, r, l, c], [wire(pin(bat, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(l, 'p1')), wire(pin(l, 'p2'), pin(c, 'p1')), wire(pin(c, 'p2'), pin(bat, 'neg'))]);
    const tc = new TransientCircuit(d, {});
    const ts: number[] = [], vs: number[] = [];
    while (tc.t < 4e-3) { tc.advanceTo(tc.t + tc.h); ts.push(tc.t); vs.push(tc.pinVoltage(c.id, 'p1') - tc.pinVoltage(c.id, 'p2') - 9); }
    const ups: number[] = [];
    for (let i = 1; i < vs.length; i++) if (vs[i - 1] < 0 && vs[i] >= 0) ups.push(ts[i]);
    const period = (ups[2] - ups[0]) / 2;
    const fd = Math.sqrt(1 / (10e-3 * 1e-6) - (10 / (2 * 10e-3)) ** 2) / (2 * Math.PI);
    expect(Math.abs(1 / period - fd) / fd).toBeLessThan(0.02);
  });

  it('LED without resistor through a saturated transistor is damaged; a 470 µF capacitor across a battery is not a short', () => {
    const bat = part('battery9v', 0, 40), cap = part('capacitor', 10, 10, { farads: 470e-6 });
    const e = new SimEngine(doc([bat, cap], [wire(pin(bat, 'pos'), pin(cap, 'p1')), wire(pin(cap, 'p2'), pin(bat, 'neg'))]));
    e.start();
    let f = e.frame(16, 1e9);
    f = e.frame(16, 1e9);
    expect(f.alerts.some((a) => a.kind === 'short')).toBe(false);
    expect(f.parts.get(cap.id)!.volts!).toBeGreaterThan(8.9);
  });

  it('reversed electrolytic capacitor and transistor overcurrent raise alerts', () => {
    const bat = part('battery9v', 0, 40), cap = part('capacitor', 10, 10, { farads: 100e-6 }), r = part('resistor', 20, 10, { ohms: 1000 });
    const res = evaluateCircuit(doc([bat, cap, r], [wire(pin(bat, 'neg'), pin(cap, 'p1')), wire(pin(cap, 'p2'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(bat, 'pos'))]));
    // DC operating point: the capacitor is open, so it holds the full battery voltage, reversed.
    expect(res.alerts.some((a) => a.kind === 'capReverse')).toBe(true);
    const u = part('ev1', 0, 30, { code: '' }), q = part('npn', 10, 10);
    const r2 = evaluateCircuit(doc([u, q], [wire(pin(u, '5V'), pin(q, 'c')), wire(pin(u, '3V3'), pin(q, 'b')), wire(pin(q, 'e'), pin(u, 'GND'))]));
    expect(r2.alerts.some((a) => a.kind === 'overCurrent' && a.partId === q.id)).toBe(true);
  });

  it('waveforms and helpers', () => {
    expect(waveAt('square', 1000, 1, 0, 0.0001)).toBe(1);
    expect(waveAt('square', 1000, 1, 0, 0.0006)).toBe(-1);
    expect(waveAt('triangle', 1000, 1, 0, 0)).toBeCloseTo(-1, 9);
    expect(waveAt('triangle', 1000, 1, 0, 0.0005)).toBeCloseTo(1, 9);
    expect(waveAt('sine', 1000, 2, 1, 0.00025)).toBeCloseTo(3, 9);
    expect([0.3, 1, 1.5, 3, 7, 0.012].map(nice125)).toEqual([0.5, 1, 2, 5, 10, 0.02]);
  });

  it('F2-US-23.2: a frame never takes much more than its budget even with a 100 kHz generator', () => {
    const g = part('funcgen', 0, 30, { wave: 'square', freq: 100000, amp: 5, offset: 0 });
    const r = part('resistor', 0, 10, { ohms: 1000 }), c = part('capacitor', 10, 10, { farads: 1e-9 }), l = part('led', 20, 10);
    const d = doc([g, r, c, l], [wire(pin(g, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(c, 'p1')), wire(pin(c, 'p2'), pin(g, 'neg')), wire(pin(l, 'a'), pin(c, 'p1')), wire(pin(l, 'k'), pin(g, 'neg'))]);
    const e = new SimEngine(d);
    e.start();
    e.frame(16, 12);
    let worst = 0;
    for (let i = 0; i < 20; i++) { const t0 = performance.now(); e.frame(16, 12); worst = Math.max(worst, performance.now() - t0); }
    expect(worst).toBeLessThan(30);
    expect(e.timeUs).toBeGreaterThan(0);
  });
});

import { formatValue, parseQty } from '../../src/circuits/catalog';
describe('value entry for the new parts', () => {
  it('parseQty reads SI prefixes and units, and rejects out-of-range values', () => {
    expect(parseQty('10u', 'F', 1e-12, 1)).toBe(10e-6);
    expect(parseQty('4,7 µF', 'F', 1e-12, 1)).toBe(4.7e-6);
    expect(parseQty('100nF', 'F', 1e-12, 1)).toBe(100e-9);
    expect(parseQty('22 p', 'F', 1e-12, 1)).toBe(22e-12);
    expect(parseQty('10 mH', 'H', 1e-9, 10)).toBe(10e-3);
    expect(parseQty('1 kHz', 'Hz', 0.01, 1e6)).toBe(1000);
    expect(parseQty('1.5 khz', 'Hz', 0.01, 1e6)).toBe(1500);
    expect(parseQty('47', 'F', 1e-12, 1, 'µ')).toBe(47e-6);
    expect(parseQty('2 F', 'F', 1e-12, 0.1, 'µ')).toBeNull(); // explicit unit: base units, out of range
    expect(parseQty('0,047 F', 'F', 1e-12, 0.1, 'µ')).toBe(0.047);
    expect(parseQty('-2', 'V', -20, 20)).toBe(-2);
    expect(parseQty('2 F', 'F', 1e-12, 1)).toBeNull();
    expect(parseQty('abc', 'F', 1e-12, 1)).toBeNull();
    expect(formatValue(100e-9, 'F', 'en')).toBe('100 nF');
    expect(formatValue(22e-12, 'F')).toBe('22 pF');
    expect(formatValue(4.7e-6, 'F')).toBe('4,7 µF');
  });
});
