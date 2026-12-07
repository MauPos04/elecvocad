import { describe, expect, it } from 'vitest';
import { gaussSolve, solveDC } from '../../src/circuits/sim/mna';
import { evaluateCircuit } from '../../src/circuits/sim/circuit';
import { buildNetlist } from '../../src/circuits/sim/netlist';
import { formatSi, parseOhms, resistorBands } from '../../src/circuits/catalog';
import { doc, part, pin, wire } from './circuit-helpers';

const within = (v: number, lo: number, hi: number) => { expect(v).toBeGreaterThanOrEqual(lo); expect(v).toBeLessThanOrEqual(hi); };

describe('MNA solver (hand-calculable references)', () => {
  it('solves a 3x3 linear system', () => {
    const A = [new Float64Array([2, 1, -1]), new Float64Array([-3, -1, 2]), new Float64Array([-2, 1, 2])];
    const b = new Float64Array([8, -11, -3]);
    expect(gaussSolve(A, b)).toBe(true);
    expect([...b].map((x) => Math.round(x * 1e9) / 1e9)).toEqual([2, 3, -1]);
  });
  it('voltage divider 9 V, 1 kΩ + 2 kΩ: 3 mA, 6 V on 2 kΩ', () => {
    const s = solveDC(3, [{ kind: 'V', p: 1, n: 0, volts: 9, r: 1e-3 }, { kind: 'R', a: 1, b: 2, ohms: 1000 }, { kind: 'R', a: 2, b: 0, ohms: 2000 }]);
    expect(s.v[2]).toBeCloseTo(6, 3);
    expect(s.v[1] - s.v[2]).toBeCloseTo(3, 3);
  });
  it('LED (Vf 2 V, Rs 2 Ω) + 220 Ω at 5 V: (5−2)/222 = 13.5 mA', () => {
    const d = { kind: 'D' as const, a: 2, k: 0, vf: 2, rs: 2 };
    const s = solveDC(3, [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'R', a: 1, b: 2, ohms: 220 }, d]);
    expect(s.current(d)).toBeCloseTo(3 / 222, 5);
  });
  it('reversed diode conducts < 1 µA', () => {
    const d = { kind: 'D' as const, a: 0, k: 2, vf: 2, rs: 2 };
    const s = solveDC(3, [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'R', a: 1, b: 2, ohms: 220 }, d]);
    expect(Math.abs(s.current(d))).toBeLessThan(1e-6);
  });
  it('floating nodes do not make the system singular', () => {
    const s = solveDC(4, [{ kind: 'R', a: 2, b: 3, ohms: 100 }]);
    expect(s.converged).toBe(true);
    expect(Number.isFinite(s.v[2])).toBe(true);
  });
});

describe('breadboard connectivity', () => {
  const bb = part('breadboard_full', 0, 0);
  it('columns a–e connect, the centre channel separates e and f, rails are continuous and separate', () => {
    const n = buildNetlist(doc([bb]));
    const at = (id: string) => n.pinNet(bb.id, id);
    expect(at('10a')).toBe(at('10e'));
    expect(at('10f')).toBe(at('10j'));
    expect(at('10e')).not.toBe(at('10f'));
    expect(at('10a')).not.toBe(at('11a'));
    expect(at('tp1')).toBe(at('tp50'));
    expect(at('tp1')).not.toBe(at('tn1'));
    expect(at('tp1')).not.toBe(at('bp1'));
  });
  it('F2-US-03.2: resistor 10a–15a + wire 10e–20e joins 10a with 20e but not 10e with 10f', () => {
    const r = part('resistor', 10, 3); // legs at (10,3)=10a and (14,3)=14a
    const r2 = part('resistor', 15, 3, {}, 180); // legs at 15a and 11a
    const w = wire([10, 7], [20, 7]);
    const n = buildNetlist(doc([bb, r, r2], [w]));
    expect(n.pinNet(r.id, 'p1')).toBe(n.pinNet(bb.id, '20e'));
    expect(n.pinNet(bb.id, '10e')).not.toBe(n.pinNet(bb.id, '10f'));
  });
  it('half breadboard has 400 points (300 + 4×25)', () => {
    expect(buildNetlist(doc([part('breadboard_half', 0, 0)])).netCount).toBe(30 * 2 + 4);
  });
});

describe('circuit evaluation (product criteria)', () => {
  const mk9 = () => part('battery9v', 0, 0);
  it('F2-US-08.1: 9 V + 1 kΩ + 2 kΩ → 3.00 mA, meter reads 6.00 V and −6.00 V reversed', () => {
    const b = mk9(), r1 = part('resistor', 10, 0, { ohms: 1000 }), r2 = part('resistor', 20, 0, { ohms: 2000 });
    const m = part('multimeter', 40, 0, { mode: 'V' }), m2 = part('multimeter', 50, 0, { mode: 'V' });
    const ws = [wire(pin(b, 'pos'), pin(r1, 'p1')), wire(pin(r1, 'p2'), pin(r2, 'p1')), wire(pin(r2, 'p2'), pin(b, 'neg')),
      wire(pin(m, 'pos'), pin(r2, 'p1')), wire(pin(m, 'com'), pin(r2, 'p2')), wire(pin(m2, 'com'), pin(r2, 'p1')), wire(pin(m2, 'pos'), pin(r2, 'p2'))];
    const res = evaluateCircuit(doc([b, r1, r2, m, m2], ws));
    within(res.parts.get(r1.id)!.current!, 2.97e-3, 3.03e-3);
    within(res.parts.get(m.id)!.reading!.value, 5.94, 6.06);
    within(res.parts.get(m2.id)!.reading!.value, -6.06, -5.94);
    expect(res.alerts.filter((a) => a.kind === 'short')).toEqual([]);
  });
  it('F2-US-08.2/.3: parallel and mixed networks', () => {
    const u = part('ev1', 0, 30), ra = part('resistor', 0, 10), rb = part('resistor', 0, 12);
    const ws = [wire(pin(u, '5V'), pin(ra, 'p1')), wire(pin(u, '5V'), pin(rb, 'p1')), wire(pin(ra, 'p2'), pin(u, 'GND2')), wire(pin(rb, 'p2'), pin(u, 'GND3'))];
    const res = evaluateCircuit(doc([u, ra, rb], ws));
    within(res.parts.get(ra.id)!.current!, 4.95e-3, 5.05e-3);
    const bat = part('battery_aa', 0, 0, { count: 4 }), r1 = part('resistor', 10, 0), r2 = part('resistor', 20, 0, { ohms: 2000 }), r3 = part('resistor', 20, 2, { ohms: 2000 });
    const m = doc([bat, r1, r2, r3], [wire(pin(bat, 'pos'), pin(r1, 'p1')), wire(pin(r1, 'p2'), pin(r2, 'p1')), wire(pin(r1, 'p2'), pin(r3, 'p1')), wire(pin(r2, 'p2'), pin(bat, 'neg')), wire(pin(r3, 'p2'), pin(bat, 'neg'))]);
    const mr = evaluateCircuit(m);
    within(mr.parts.get(r1.id)!.current!, 2.97e-3, 3.03e-3);
    within(mr.pinVoltage(r2.id, 'p1') - mr.pinVoltage(r2.id, 'p2'), 2.97, 3.03);
  });
  const ledCircuit = (ohms: number, color = 'red') => {
    const u = part('ev1', 0, 30), r = part('resistor', 0, 10, { ohms }), l = part('led', 10, 10, { color }), am = part('multimeter', 20, 0, { mode: 'A' });
    return { u, r, l, am, d: doc([u, r, l, am], [wire(pin(u, '5V'), pin(am, 'pos')), wire(pin(am, 'com'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(l, 'a')), wire(pin(l, 'k'), pin(u, 'GND'))]) };
  };
  it('F2-US-06.1–.4: LED + resistor currents, warning above 20 mA', () => {
    const c220 = ledCircuit(220);
    const r = evaluateCircuit(c220.d);
    within(r.parts.get(c220.am.id)!.reading!.value, 12.9e-3, 14.3e-3);
    expect(r.parts.get(c220.l.id)!.brightness!).toBeGreaterThan(0.6);
    expect(r.alerts.some((a) => a.kind === 'ledOver')).toBe(false);
    const c1k = ledCircuit(1000);
    const r1k = evaluateCircuit(c1k.d);
    within(r1k.parts.get(c1k.l.id)!.current!, 2.85e-3, 3.15e-3);
    expect(r1k.parts.get(c1k.l.id)!.brightness!).toBeLessThan(r.parts.get(c220.l.id)!.brightness!);
    const c100 = ledCircuit(100);
    const r100 = evaluateCircuit(c100.d);
    within(r100.parts.get(c100.l.id)!.current!, 28.5e-3, 31.5e-3);
    expect(r100.alerts.find((a) => a.kind === 'ledOver')?.partId).toBe(c100.l.id);
    const cg = ledCircuit(220, 'green');
    within(evaluateCircuit(cg.d).parts.get(cg.l.id)!.current!, 12.1e-3, 13.4e-3);
  });
  it('F2-US-06.5: reversed LED stays off with a polarity alert', () => {
    const u = part('ev1', 0, 30), r = part('resistor', 0, 10, { ohms: 220 }), l = part('led', 10, 10);
    const res = evaluateCircuit(doc([u, r, l], [wire(pin(u, '5V'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(l, 'k')), wire(pin(l, 'a'), pin(u, 'GND'))]));
    expect(Math.abs(res.parts.get(l.id)!.current!)).toBeLessThan(1e-6);
    expect(res.alerts.some((a) => a.kind === 'polarity' && a.partId === l.id)).toBe(true);
    expect(res.newlyDamaged).toEqual([]);
  });
  it('F2-US-07: LED straight on 9 V is damaged (≥ 100 mA), not a short', () => {
    const b = mk9(), l = part('led', 10, 10);
    const res = evaluateCircuit(doc([b, l], [wire(pin(b, 'pos'), pin(l, 'a')), wire(pin(l, 'k'), pin(b, 'neg'))]));
    expect(res.newlyDamaged).toEqual([l.id]);
    expect(res.alerts.some((a) => a.kind === 'short')).toBe(false);
    const again = evaluateCircuit(doc([b, l], [wire(pin(b, 'pos'), pin(l, 'a')), wire(pin(l, 'k'), pin(b, 'neg'))]), { damaged: new Set([l.id]) });
    expect(again.parts.get(l.id)!.damaged).toBe(true);
    expect(again.parts.get(l.id)!.brightness).toBe(0);
  });
  it('F2-US-09.1: wire across the battery is a short, readings stay finite', () => {
    const b = mk9(), m = part('multimeter', 10, 0);
    const res = evaluateCircuit(doc([b, m], [wire(pin(b, 'pos'), pin(b, 'neg')), wire(pin(m, 'pos'), pin(b, 'pos')), wire(pin(m, 'com'), pin(b, 'neg'))]));
    expect(res.alerts.find((a) => a.kind === 'short')?.partId).toBe(b.id);
    expect(Number.isFinite(res.parts.get(m.id)!.reading!.value)).toBe(true);
    const am = part('multimeter', 20, 0, { mode: 'A' }), b2 = mk9();
    const r2 = evaluateCircuit(doc([b2, am], [wire(pin(b2, 'pos'), pin(am, 'pos')), wire(pin(am, 'com'), pin(b2, 'neg'))]));
    expect(r2.alerts.some((a) => a.kind === 'short')).toBe(true);
  });
  it('F2-US-09.2/08.5: dangling resistor leg → unconnected alert and no current', () => {
    const b = mk9(), r = part('resistor', 10, 0);
    const res = evaluateCircuit(doc([b, r], [wire(pin(b, 'pos'), pin(r, 'p1'))]));
    expect(res.alerts.find((a) => a.kind === 'unconnected' && a.partId === r.id)?.pins).toEqual(['p2']);
    expect(Math.abs(res.parts.get(r.id)!.current!)).toBeLessThan(1e-6);
  });
  it('F2-US-10.1: pushbutton lights the LED only while pressed', () => {
    const u = part('ev1', 0, 30), btn = part('button', 0, 10), r = part('resistor', 10, 10, { ohms: 220 }), l = part('led', 20, 10);
    const d = doc([u, btn, r, l], [wire(pin(u, '5V'), pin(btn, '1a')), wire(pin(btn, '2a'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(l, 'a')), wire(pin(l, 'k'), pin(u, 'GND'))]);
    expect(evaluateCircuit(d).parts.get(l.id)!.brightness).toBe(0);
    within(evaluateCircuit(d, { pressed: new Set([btn.id]) }).parts.get(l.id)!.current!, 12.9e-3, 14.3e-3);
  });
  it('F2-US-10.2: 10 kΩ pot between 5 V and GND: 2.5 V at centre, 0 and 5 V at the ends', () => {
    const u = part('ev1', 0, 30), pot = part('pot', 0, 10), m = part('multimeter', 10, 0);
    const d = doc([u, pot, m], [wire(pin(u, '5V'), pin(pot, 'r')), wire(pin(pot, 'l'), pin(u, 'GND')), wire(pin(m, 'pos'), pin(pot, 'w')), wire(pin(m, 'com'), pin(u, 'GND2'))]);
    within(evaluateCircuit(d).parts.get(m.id)!.reading!.value, 2.45, 2.55);
    within(evaluateCircuit(d, { live: new Map([[pot.id, { pos: 0 }]]) }).parts.get(m.id)!.reading!.value, -0.01, 0.01);
    within(evaluateCircuit(d, { live: new Map([[pot.id, { pos: 1 }]]) }).parts.get(m.id)!.reading!.value, 4.95, 5.05);
  });
  it('F2-US-10.3: TMP36 at 25 °C gives 0.75 V; LDR divider is monotonic with light', () => {
    const u = part('ev1', 0, 30), t = part('tmp36', 0, 10), m = part('multimeter', 10, 0);
    const d = doc([u, t, m], [wire(pin(u, '5V'), pin(t, 'vs')), wire(pin(t, 'gnd'), pin(u, 'GND')), wire(pin(m, 'pos'), pin(t, 'vout')), wire(pin(m, 'com'), pin(u, 'GND2'))]);
    within(evaluateCircuit(d).parts.get(m.id)!.reading!.value, 0.735, 0.765);
    const ldr = part('ldr', 0, 12), r = part('resistor', 10, 12, { ohms: 10000 }), m2 = part('multimeter', 20, 0);
    const d2 = doc([u, ldr, r, m2], [wire(pin(u, '5V'), pin(ldr, 'p1')), wire(pin(ldr, 'p2'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(u, 'GND')), wire(pin(m2, 'pos'), pin(r, 'p1')), wire(pin(m2, 'com'), pin(u, 'GND2'))]);
    const vs = [0, 25, 50, 75, 100].map((light) => evaluateCircuit(d2, { live: new Map([[ldr.id, { light }]]) }).parts.get(m2.id)!.reading!.value);
    for (let i = 1; i < vs.length; i++) expect(vs[i]).toBeGreaterThan(vs[i - 1]);
  });
  it('F2-US-10.4: slide switch moves the common between its two contacts', () => {
    const b = mk9(), sw = part('switch_slide', 10, 0), l1 = part('resistor', 20, 0), l2 = part('resistor', 20, 4);
    const ws = [wire(pin(b, 'pos'), pin(sw, 'c')), wire(pin(sw, 'l'), pin(l1, 'p1')), wire(pin(sw, 'r'), pin(l2, 'p1')), wire(pin(l1, 'p2'), pin(b, 'neg')), wire(pin(l2, 'p2'), pin(b, 'neg'))];
    const left = evaluateCircuit(doc([b, sw, l1, l2], ws));
    expect(left.parts.get(l1.id)!.current!).toBeGreaterThan(8e-3);
    expect(Math.abs(left.parts.get(l2.id)!.current!)).toBeLessThan(1e-6);
    const right = evaluateCircuit(doc([b, { ...sw, props: { pos: 'r' } }, l1, l2], ws));
    expect(Math.abs(right.parts.get(l1.id)!.current!)).toBeLessThan(1e-6);
  });
  it('F2-US-12.3: ohmmeter reads 500 Ω on 1 kΩ ∥ 1 kΩ, OL when open', () => {
    const ra = part('resistor', 0, 0), rb = part('resistor', 0, 2), m = part('multimeter', 10, 0, { mode: 'R' }), m2 = part('multimeter', 20, 0, { mode: 'R' });
    const ws = [wire(pin(ra, 'p1'), pin(rb, 'p1')), wire(pin(ra, 'p2'), pin(rb, 'p2')), wire(pin(m, 'pos'), pin(ra, 'p1')), wire(pin(m, 'com'), pin(ra, 'p2')), wire(pin(m2, 'pos'), [90, 90])];
    const res = evaluateCircuit(doc([ra, rb, m, m2], ws));
    within(res.parts.get(m.id)!.reading!.value, 495, 505);
    expect(res.parts.get(m2.id)!.reading!.ol).toBe(true);
  });
  it('F2-US-09.3 / 12.4: board pins — 50 mA alert, PWM average 2.5 V', () => {
    const u = part('ev1', 0, 30), r = part('resistor', 0, 10, { ohms: 100 }), m = part('multimeter', 10, 0);
    const d = doc([u, r, m], [wire(pin(u, 'D9'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(u, 'GND')), wire(pin(m, 'pos'), pin(u, 'D9')), wire(pin(m, 'com'), pin(u, 'GND2'))]);
    const drives = (pd: { mode: 'out'; level: number; duty?: number }) => new Map([[u.id, Array.from({ length: 20 }, (_, i) => (i === 9 ? pd : { mode: 'in' as const, level: 0 }))]]);
    const hi = evaluateCircuit(d, { drives: drives({ mode: 'out', level: 1 }) });
    expect(hi.alerts.find((a) => a.kind === 'pinOver')?.pins).toEqual(['D9']);
    const pwm = evaluateCircuit(d, { drives: drives({ mode: 'out', level: 1, duty: 127 / 255 }) });
    within(pwm.parts.get(m.id)!.reading!.value, 2.4, 2.6);
  });
});

describe('values and labels', () => {
  it('parses resistances with units and rejects out-of-range values', () => {
    expect(parseOhms('220')).toBe(220);
    expect(parseOhms('4,7', 'kΩ')).toBe(4700);
    expect(parseOhms('4.7k')).toBe(4700);
    expect(parseOhms('1M')).toBe(1e6);
    expect(parseOhms('0.5')).toBeNull();
    expect(parseOhms('20M')).toBeNull();
    expect(parseOhms('abc')).toBeNull();
  });
  it('formats with SI prefix and 3 significant digits', () => {
    expect(formatSi(0.0135, 'A')).toBe('13,5 mA');
    expect(formatSi(6, 'V', 'en')).toBe('6.00 V');
    expect(formatSi(4700, 'Ω')).toBe('4,70 kΩ');
  });
  it('colour bands: 220 Ω = red red brown gold, 4.7 kΩ = yellow violet red gold', () => {
    expect(resistorBands(220)).toEqual(['red', 'red', 'brown', 'gold']);
    expect(resistorBands(4700)).toEqual(['yellow', 'violet', 'red', 'gold']);
    expect(resistorBands(1000)).toEqual(['brown', 'black', 'red', 'gold']);
  });
});

import { formatValue } from '../../src/circuits/catalog';
import { describe as d2, expect as e2, it as i2 } from 'vitest';
d2('formatValue', () => {
  i2('drops trailing zeros', () => {
    e2(formatValue(1000, 'Ω')).toBe('1 kΩ');
    e2(formatValue(4700, 'Ω')).toBe('4,7 kΩ');
    e2(formatValue(220, 'Ω')).toBe('220 Ω');
    e2(formatValue(1500, 'Ω', 'en')).toBe('1.5 kΩ');
  });
});
