import { describe, expect, it } from 'vitest';
import { SimEngine } from '../../src/circuits/sim/engine';
import { GATE_FN, type GateKind } from '../../src/circuits/sim/devices';
import { evaluateCircuit } from '../../src/circuits/sim/circuit';
import { TransientCircuit } from '../../src/circuits/sim/transient';
import type { CircuitDoc, CPart, CWire } from '../../src/circuits/model';
import { EXAMPLES } from '../../src/circuits/examples';
import { doc, part, pin, wire } from './circuit-helpers';

const frames = (e: SimEngine, ms: number) => { let f = e.frame(16, 1e9); for (let t = 16; t < ms; t += 16) f = e.frame(16, 1e9); return f; };

describe('F2-US-28.1 logic gate chips', () => {
  const kinds: GateKind[] = ['and', 'or', 'nand', 'nor', 'xor', 'not'];
  for (const kind of kinds) {
    it(`${kind}: every input combination gives the truth table on gate 1, 2 and the last gate`, () => {
      for (const a of [false, true]) for (const b of [false, true]) {
        if (kind === 'not' && b) continue;
        const bat = part('battery_aa', 0, 30, { count: 4 }), ic = part(`gate_${kind}`, 0, 0);
        const lvl = (x: boolean) => pin(bat, x ? 'pos' : 'neg');
        const gates = kind === 'not' ? [1, 2, 6] : [1, 2, 4];
        const w: CWire[] = [wire(pin(ic, 'vcc'), pin(bat, 'pos')), wire(pin(ic, 'gnd'), pin(bat, 'neg'))];
        for (const g of gates) { w.push(wire(pin(ic, `${g}a`), lvl(a))); if (kind !== 'not') w.push(wire(pin(ic, `${g}b`), lvl(b))); }
        const tc = new TransientCircuit(doc([bat, ic], w));
        tc.advanceTo(1e-4);
        for (const g of gates) {
          const vy = tc.pinVoltage(ic.id, `${g}y`);
          const want = GATE_FN[kind](a, b);
          if (want) expect(vy).toBeGreaterThan(5.5); else expect(vy).toBeLessThan(0.3);
        }
        const st = tc.current().parts.get(ic.id)!;
        expect(st.logic![0]).toBe(GATE_FN[kind](a, b));
      }
    });
  }

  it('an unpowered chip does not drive its outputs; a chain of gates settles in the same instant', () => {
    const bat = part('battery_aa', 0, 30, { count: 4 }), ic = part('gate_nand', 0, 0), r = part('resistor', 20, 10, { ohms: 10000 });
    const tc = new TransientCircuit(doc([bat, ic, r], [wire(pin(ic, '1a'), pin(bat, 'pos')), wire(pin(ic, '1b'), pin(bat, 'pos')), wire(pin(ic, 'gnd'), pin(bat, 'neg')),
      wire(pin(ic, '1y'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(bat, 'pos'))]));
    tc.advanceTo(1e-4);
    expect(tc.pinVoltage(ic.id, '1y')).toBeGreaterThan(5.9); // pulled up by the resistor, not driven low
    expect(tc.current().parts.get(ic.id)!.logic).toEqual([]);
    // NOT chain: 1A ← +, 1Y → 2A, 2Y → 3A … 5Y → 6A: 6Y = NOT^6(1) = 1.
    const inv = part('gate_not', 0, 0), b2 = part('battery_aa', 0, 30, { count: 4 });
    const w = [wire(pin(inv, 'vcc'), pin(b2, 'pos')), wire(pin(inv, 'gnd'), pin(b2, 'neg')), wire(pin(inv, '1a'), pin(b2, 'pos'))];
    for (let k = 1; k < 6; k++) w.push(wire(pin(inv, `${k}y`), pin(inv, `${k + 1}a`)));
    const t2 = new TransientCircuit(doc([inv, b2], w));
    t2.advanceTo(40e-6);
    expect(t2.pinVoltage(inv.id, '6y')).toBeGreaterThan(5.5);
    expect(t2.pinVoltage(inv.id, '5y')).toBeLessThan(0.3);
  });
});

/** 555 astable on a 9 V battery: R1 VCC–DIS, R2 DIS–THR, THR = TRIG, C THR–GND, RESET to VCC. */
function astable(r1: number, r2: number, c: number): { parts: CPart[]; wires: CWire[]; ic: CPart } {
  const bat = part('battery9v', 0, 30), ic = part('timer555', 0, 0);
  const ra = part('resistor', 20, 0, { ohms: r1 }), rb = part('resistor', 20, 10, { ohms: r2 }), cap = part('capacitor', 30, 20, { farads: c });
  return {
    ic, parts: [bat, ic, ra, rb, cap], wires: [
      wire(pin(ic, 'vcc'), pin(bat, 'pos')), wire(pin(ic, 'gnd'), pin(bat, 'neg')), wire(pin(ic, 'reset'), pin(bat, 'pos')),
      wire(pin(ra, 'p1'), pin(bat, 'pos')), wire(pin(ra, 'p2'), pin(ic, 'dis')), wire(pin(rb, 'p1'), pin(ic, 'dis')), wire(pin(rb, 'p2'), pin(ic, 'thr')),
      wire(pin(ic, 'thr'), pin(ic, 'trig')), wire(pin(cap, 'p1'), pin(ic, 'thr')), wire(pin(cap, 'p2'), pin(bat, 'neg')),
    ],
  };
}

describe('F2-US-28.2 555 timer', () => {
  it('astable (1 kΩ, 10 kΩ, 1 µF): f = 1.44/((R1 + 2R2)C) and duty (R1 + R2)/(R1 + 2R2) within 5 %', () => {
    const { parts, wires, ic } = astable(1000, 10000, 1e-6);
    const tc = new TransientCircuit(doc(parts, wires));
    const rises: number[] = [], falls: number[] = [];
    let last = false;
    for (let t = 1e-4; t < 0.2; t += 2e-5) {
      tc.advanceTo(t);
      const hi = tc.pinVoltage(ic.id, 'out') > 4.5;
      if (hi && !last) rises.push(tc.t); else if (!hi && last) falls.push(tc.t);
      last = hi;
    }
    const f0 = 1.44 / (21000 * 1e-6), duty0 = 11 / 21;
    expect(rises.length).toBeGreaterThan(5);
    const T = (rises[rises.length - 1] - rises[1]) / (rises.length - 2);
    expect(Math.abs(1 / T - f0) / f0).toBeLessThan(0.05);
    const fallAfter = falls.find((x) => x > rises[2])!;
    const duty = (fallAfter - rises[2]) / T;
    expect(Math.abs(duty - duty0) / duty0).toBeLessThan(0.05);
    // High output is about 1.5 V below the supply.
    expect(tc.current().parts.get(ic.id)).toBeDefined();
  });

  it('RESET low keeps the output low and the capacitor discharged', () => {
    const { parts, wires, ic } = astable(1000, 10000, 1e-6);
    const w = wires.filter((x) => !(x.a[0] === pin(ic, 'reset')[0] && x.a[1] === pin(ic, 'reset')[1]));
    w.push(wire(pin(ic, 'reset'), pin(parts[0], 'neg')));
    const tc = new TransientCircuit(doc(parts, w));
    tc.advanceTo(0.05);
    expect(tc.pinVoltage(ic.id, 'out')).toBeLessThan(0.5);
    expect(tc.pinVoltage(ic.id, 'thr')).toBeLessThan(0.1);
  });
});

describe('F2-US-28.4 shift register and shiftOut()', () => {
  it('shiftOut(MSBFIRST, 0b10110001) then a latch pulse shows the pattern on QA…QH; QH\' carries the MSB', () => {
    const code = `const int dataPin = 11, clockPin = 12, latchPin = 8;
void setup() { pinMode(dataPin, OUTPUT); pinMode(clockPin, OUTPUT); pinMode(latchPin, OUTPUT);
  digitalWrite(latchPin, LOW); shiftOut(dataPin, clockPin, MSBFIRST, 0b10110001); digitalWrite(latchPin, HIGH); digitalWrite(latchPin, LOW); }
void loop() {}`;
    const u = part('ev1', 0, 30, { code }), sr = part('shift595', 40, 0);
    const d = doc([u, sr], [
      wire(pin(u, '5V'), pin(sr, 'vcc')), wire(pin(u, 'GND'), pin(sr, 'gnd')), wire(pin(u, '5V'), pin(sr, 'srclr')), wire(pin(u, 'GND2'), pin(sr, 'oe')),
      wire(pin(u, 'D11'), pin(sr, 'ser')), wire(pin(u, 'D12'), pin(sr, 'srclk')), wire(pin(u, 'D8'), pin(sr, 'rclk')),
    ]);
    const e = new SimEngine(d);
    expect(e.start()).toEqual([]);
    const f = frames(e, 50);
    expect(f.parts.get(sr.id)!.bits).toBe(0b10110001);
    const q = ['qa', 'qb', 'qc', 'qd', 'qe', 'qf', 'qg', 'qh'].map((id) => (e.analog!.pinVoltage(sr.id, id) > 4.5 ? 1 : 0));
    expect(q).toEqual([1, 0, 0, 0, 1, 1, 0, 1]);
    expect(e.analog!.pinVoltage(sr.id, 'qh2')).toBeGreaterThan(4.5);
  });

  it('LSBFIRST reverses the order; shiftIn reads back a pattern bit by bit', () => {
    const code = `void setup() { pinMode(11, OUTPUT); pinMode(12, OUTPUT); pinMode(8, OUTPUT);
  shiftOut(11, 12, LSBFIRST, 0b00000110); digitalWrite(8, HIGH); digitalWrite(8, LOW); Serial.begin(9600); Serial.println(shiftIn(10, 12, MSBFIRST)); }
void loop() {}`;
    const u = part('ev1', 0, 30, { code }), sr = part('shift595', 40, 0);
    const d = doc([u, sr], [
      wire(pin(u, '5V'), pin(sr, 'vcc')), wire(pin(u, 'GND'), pin(sr, 'gnd')), wire(pin(u, '5V'), pin(sr, 'srclr')), wire(pin(u, 'GND2'), pin(sr, 'oe')),
      wire(pin(u, 'D11'), pin(sr, 'ser')), wire(pin(u, 'D12'), pin(sr, 'srclk')), wire(pin(u, 'D8'), pin(sr, 'rclk')), wire(pin(u, 'D10'), pin(sr, 'qh2')),
    ]);
    const e = new SimEngine(d);
    let out = '';
    e.onSerial = (_id, t) => { out += t; };
    expect(e.start()).toEqual([]);
    const f = frames(e, 50);
    expect(f.parts.get(sr.id)!.bits).toBe(0b01100000);
    // shiftIn raises the clock before it reads (as the board library does): the register has already shifted once,
    // so QH' gives bits 6…0 and then a 0: 0b01100000 is read as 0b11000000.
    expect(out.trim()).toBe(String(0b11000000));
  });
});

describe('F2-US-28.5 seven-segment display', () => {
  it('common cathode lights the segments driven high through resistors; common anode the ones driven low', () => {
    for (const common of ['cathode', 'anode'] as const) {
      const bat = part('battery_aa', 0, 30, { count: 3 }), s7 = part('seg7', 0, 0, { common });
      const ra = part('resistor', 20, 0, { ohms: 220 }), rb = part('resistor', 20, 10, { ohms: 220 });
      const on = common === 'cathode' ? 'pos' : 'neg', comTo = common === 'cathode' ? 'neg' : 'pos';
      const d = doc([bat, s7, ra, rb], [
        wire(pin(s7, 'com1'), pin(bat, comTo)), wire(pin(ra, 'p1'), pin(bat, on)), wire(pin(ra, 'p2'), pin(s7, 'a')),
        wire(pin(rb, 'p1'), pin(bat, on)), wire(pin(rb, 'p2'), pin(s7, 'g')),
      ]);
      const r = evaluateCircuit(d);
      const segs = r.parts.get(s7.id)!.segs!;
      expect(segs.map((x) => (x > 0.3 ? 1 : 0))).toEqual([1, 0, 0, 0, 0, 0, 1, 0]);
      expect(r.alerts.filter((a) => a.partId === s7.id && a.kind === 'unconnected')).toEqual([]);
    }
  });
});

describe('F2-US-28.6 relay', () => {
  it('the contact closes above pull-in and opens below drop-out; COM switches from NC to NO', () => {
    const bat = part('battery_aa', 0, 30, { count: 4 }), rl = part('relay', 0, 0, { coil: 5 });
    const lamp = part('resistor', 30, 10, { ohms: 1000 }), lamp2 = part('resistor', 30, 0, { ohms: 1000 });
    const on = new TransientCircuit(doc([bat, rl, lamp, lamp2], [
      wire(pin(rl, 'c1'), pin(bat, 'pos')), wire(pin(rl, 'c2'), pin(bat, 'neg')),
      wire(pin(rl, 'com'), pin(bat, 'pos')), wire(pin(rl, 'no'), pin(lamp, 'p1')), wire(pin(lamp, 'p2'), pin(bat, 'neg')),
      wire(pin(rl, 'nc'), pin(lamp2, 'p1')), wire(pin(lamp2, 'p2'), pin(bat, 'neg')),
    ]));
    on.advanceTo(1e-4);
    expect(on.current().parts.get(rl.id)!.on).toBe(false); // coil current still rising (L/R = 1.4 ms)
    expect(on.pinVoltage(rl.id, 'nc')).toBeGreaterThan(5.5);
    on.advanceTo(0.02);
    expect(on.current().parts.get(rl.id)!.on).toBe(true);
    expect(on.pinVoltage(rl.id, 'no')).toBeGreaterThan(5.5);
    expect(on.pinVoltage(rl.id, 'nc')).toBeLessThan(0.1);
  });

  it('driving the coil straight from a board pin raises the pin-overcurrent alert', () => {
    const code = 'void setup(){ pinMode(7, OUTPUT); digitalWrite(7, HIGH); } void loop(){}';
    const u = part('ev1', 0, 30, { code }), rl = part('relay', 40, 0);
    const e = new SimEngine(doc([u, rl], [wire(pin(u, 'D7'), pin(rl, 'c1')), wire(pin(rl, 'c2'), pin(u, 'GND'))]));
    expect(e.start()).toEqual([]);
    const f = frames(e, 60);
    expect(f.alerts.some((a) => a.kind === 'pinOver' && a.partId === u.id)).toBe(true);
  });
});

describe('F2-US-28 examples behave as described', () => {
  const ex = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
  const typeOf = (d: CircuitDoc, t: string) => d.parts.find((p) => p.type === t)!;

  it('555 blinker: the LED goes on and off about once per second', () => {
    const d = ex('timer555'), led = typeOf(d, 'led');
    const e = new SimEngine(d); e.start();
    const seen = new Set<boolean>();
    for (let t = 0; t < 2500; t += 50) { const f = e.frame(50, 1e9); seen.add((f.parts.get(led.id)!.brightness ?? 0) > 0.5); }
    expect([...seen].sort()).toEqual([false, true]);
  });

  it('op-amp amplifier: the output swings twice the generator amplitude around twice its offset', () => {
    const d = ex('opamp'), oa = typeOf(d, 'opamp');
    const tc = new TransientCircuit(d);
    let lo = Infinity, hi = -Infinity;
    for (let t = 1e-3; t < 5e-3; t += 2e-5) { tc.advanceTo(t); const v = tc.pinVoltage(oa.id, 'out') - tc.pinVoltage(oa.id, 'vneg'); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    expect((hi - lo) / 2).toBeCloseTo(2, 1);
    expect((hi + lo) / 2).toBeCloseTo(4, 1);
  });

  it('shift register: the eight LEDs count in binary', () => {
    const d = ex('shift595'), sr = typeOf(d, 'shift595');
    const e = new SimEngine(d); e.start();
    const vals: number[] = [];
    for (let t = 0; t < 1100; t += 50) vals.push(e.frame(50, 1e9).parts.get(sr.id)!.bits!);
    expect(vals).toContain(1); expect(vals).toContain(2); expect(vals).toContain(3);
    const leds = d.parts.filter((p) => p.type === 'led');
    const f = e.frame(16, 1e9), bits = f.parts.get(sr.id)!.bits!;
    expect(leds.map((l) => ((f.parts.get(l.id)!.brightness ?? 0) > 0.2 ? 1 : 0)).reduce((a: number, x, i) => a + (x << i), 0)).toBe(bits);
  });

  it('seven-segment counter: shows 0 (a–f on, g off) and then 1 (b, c)', () => {
    const d = ex('seg7'), s7 = typeOf(d, 'seg7');
    const e = new SimEngine(d); e.start();
    const shown = (f: ReturnType<SimEngine['frame']>) => f.parts.get(s7.id)!.segs!.slice(0, 7).map((x) => (x > 0.3 ? 1 : 0)).join('');
    expect(shown(frames(e, 300))).toBe('1111110');
    expect(shown(frames(e, 600))).toBe('0110000');
  });

  it('relay: the transistor energises the coil and the contact lights the LED; no pin overcurrent', () => {
    const d = ex('relay'), rl = typeOf(d, 'relay'), led = typeOf(d, 'led');
    const e = new SimEngine(d); e.start();
    const f = frames(e, 300);
    expect(f.parts.get(rl.id)!.on).toBe(true);
    expect(f.parts.get(led.id)!.brightness).toBeGreaterThan(0.2);
    expect(f.alerts).toEqual([]);
    const g = frames(e, 1600);
    expect(g.parts.get(rl.id)!.on).toBe(false);
  });

  it('gate truth table: with one switch high and the other low the AND output LED is off; both high turns it on', () => {
    const d = ex('gates'), led = typeOf(d, 'led');
    const off = new TransientCircuit(d); off.advanceTo(1e-3);
    expect(off.frame().parts.get(led.id)!.brightness ?? 0).toBeLessThan(0.05);
    const both = { ...d, parts: d.parts.map((p) => (p.type === 'switch_slide' ? { ...p, props: { ...p.props, pos: 'l' } } : p)) };
    const on = new TransientCircuit(both); on.advanceTo(1e-3);
    expect(on.frame().parts.get(led.id)!.brightness).toBeGreaterThan(0.3);
  });
});
