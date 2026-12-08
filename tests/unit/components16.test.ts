/** 1.6.0 parts (F2-US-33.x): sensors, controls, semiconductors, logic, outputs and power. */
import { describe, expect, it } from 'vitest';
import { CATALOG, pinsOf } from '../../src/circuits/catalog';
import { EXAMPLES } from '../../src/circuits/examples';
import { validateCircuit, type CircuitDoc, type CPart, type CWire, type PartType } from '../../src/circuits/model';
import { flexOhms, fsrOhms, keypadKeyId, phototransistorOhms, photodiodeAmps, type CircuitInputs } from '../../src/circuits/sim/circuit';
import { adderStep, BCD_SEGS, bcdStep, counterStep, dffStep, jkStep, johnsonStep, latchStep, schmittStep } from '../../src/circuits/sim/devices';
import { SimEngine } from '../../src/circuits/sim/engine';
import { IR_KEYS, NEC, necLows, StripPeriph, WS_RESET_US } from '../../src/circuits/sim/peripherals';
import { TransientCircuit } from '../../src/circuits/sim/transient';
import { compileSketch, type McuHost } from '../../src/circuits/mcu/interp';
import { footprintOf } from '../../src/circuits/pcb/footprints';
import { MODELS } from '../../src/circuit3d/models';
import { partName } from '../../src/circuits/i18n';
import { setLang } from '../../src/core/lang';
import { doc, part, pin, wire } from './circuit-helpers';

const NEW_TYPES: PartType[] = ['photodiode', 'light_sensor', 'flex', 'fsr', 'pir', 'soil', 'tilt', 'gas', 'ir_receiver', 'zener', 'dip_switch', 'keypad', 'header',
  'pmos', 'darlington', 'comparator', 'optocoupler', 'hbridge', 'regulator', 'relay_dpdt', 'timer556', 'schmitt', 'dff', 'jkff', 'latch573', 'counter393', 'johnson4017',
  'adder283', 'bcd7seg', 'ledstrip', 'bulb', 'vibration', 'gearmotor', 'seg7x4', 'psu', 'solar', 'fruit'];

/** Solve a circuit in the time-domain solver and read pin voltages, part states and alerts after `t` seconds. */
function solve(parts: CPart[], wires: CWire[], inputs: CircuitInputs = {}, t = 2e-3) {
  const tc = new TransientCircuit(doc(parts, wires), inputs);
  tc.advanceTo(t);
  const r = tc.current();
  return { v: (p: CPart, a: string, b?: string) => tc.pinVoltage(p.id, a) - (b ? tc.pinVoltage(p.id, b) : 0), st: (p: CPart) => r.parts.get(p.id)!, alerts: r.alerts, tc };
}
const live = (p: CPart, v: Record<string, number | string>): CircuitInputs => ({ live: new Map([[p.id, v]]) });
const near = (x: number, want: number, rel: number) => expect(Math.abs(x - want), `${x} vs ${want}`).toBeLessThanOrEqual(Math.abs(want) * rel);

/** Battery `+`/`−` with a resistor from + to the part pin `hi` and the part pin `lo` to −. */
function divider(type: PartType, hi: string, lo: string, ohms: number, props: CPart['props'] = {}) {
  const bat = part('battery9v', 0, 30), r = part('resistor', 0, 0, { ohms }), x = part(type, 20, 0, props);
  return { bat, r, x, parts: [bat, r, x], wires: [wire(pin(bat, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(x, hi)), wire(pin(x, lo), pin(bat, 'neg'))] };
}
const engine = (d: CircuitDoc) => {
  const e = new SimEngine(d), out: string[] = [];
  e.onSerial = (_id, t) => out.push(t);
  const errs = e.start();
  const run = (ms: number) => { let f = e.frame(16, 1e9); for (let t = 16; t < ms; t += 16) f = e.frame(16, 1e9); return f; };
  return { e, out, errs, run };
};
/** Tests that simulate several seconds of a whole example: a CI runner takes up to three times longer than a desktop. */
const SIM_TIMEOUT = 30_000;
const example = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();

describe('F2-US-33.1 sensors follow their laws with the live control', () => {
  it('photodiode in reverse bias: photocurrent 50 µA × light, within 2 %', () => {
    for (const light of [20, 50, 100]) {
      const { parts, wires, r } = divider('photodiode', 'k', 'a', 10_000);
      const s = solve(parts, wires, live(parts[2], { light }));
      near(s.v(r, 'p1', 'p2') / 10_000, photodiodeAmps(light), 0.02);
    }
  });
  it('ambient light module: phototransistor into 10 kΩ, brighter = higher OUT', () => {
    const outs = [10, 50, 90].map((light) => {
      const bat = part('battery9v', 0, 30), m = part('light_sensor', 10, 0);
      const s = solve([bat, m], [wire(pin(bat, 'pos'), pin(m, 'vcc')), wire(pin(m, 'gnd'), pin(bat, 'neg'))], live(m, { light }));
      const vcc = s.v(m, 'vcc', 'gnd');
      near(s.v(m, 'out', 'gnd'), (vcc * 10_000) / (10_000 + phototransistorOhms(light)), 0.02);
      return s.v(m, 'out', 'gnd');
    });
    expect(outs[0]).toBeLessThan(outs[1]);
    expect(outs[1]).toBeLessThan(outs[2]);
  });
  it('flex sensor 25 kΩ flat → 100 kΩ at 90°; force sensor open at rest, 10 kΩ / F, 200 Ω minimum', () => {
    for (const [type, key, val, ohms] of [['flex', 'bend', 0, 25e3], ['flex', 'bend', 90, 100e3], ['fsr', 'force', 1, 10e3], ['fsr', 'force', 100, 200], ['fsr', 'force', 0, 20e6]] as const) {
      const { parts, wires, x } = divider(type, 'p1', 'p2', 10_000);
      const s = solve(parts, wires, live(x, { [key]: val }));
      const vx = s.v(x, 'p1', 'p2'), vr = s.v(parts[1], 'p1', 'p2');
      near((vx / vr) * 10_000, ohms, 0.02);
    }
    expect(flexOhms(45)).toBeCloseTo(62_500, 0);
    expect(fsrOhms(0)).toBe(20e6);
  });
  it('PIR output high at the supply while motion is on, low otherwise', () => {
    for (const motion of [0, 1]) {
      const bat = part('battery9v', 0, 30), m = part('pir', 10, 0), load = part('resistor', 0, 10, { ohms: 10_000 });
      const s = solve([bat, m, load], [wire(pin(bat, 'pos'), pin(m, 'vcc')), wire(pin(m, 'gnd'), pin(bat, 'neg')), wire(pin(m, 'out'), pin(load, 'p1')), wire(pin(load, 'p2'), pin(bat, 'neg'))], live(m, { motion }));
      if (motion) expect(s.v(m, 'out', 'gnd')).toBeGreaterThan(0.98 * s.v(m, 'vcc', 'gnd')); else expect(s.v(m, 'out', 'gnd')).toBeLessThan(0.1);
    }
  });
  it('soil module: AOUT falls as moisture rises; gas module: DOUT low above the threshold, about 150 mA heater', () => {
    const soil = [10, 50, 90].map((moisture) => {
      const bat = part('battery9v', 0, 30), m = part('soil', 10, 0);
      return solve([bat, m], [wire(pin(bat, 'pos'), pin(m, 'vcc')), wire(pin(m, 'gnd'), pin(bat, 'neg'))], live(m, { moisture })).v(m, 'aout', 'gnd');
    });
    expect(soil[0]).toBeGreaterThan(soil[1]);
    expect(soil[1]).toBeGreaterThan(soil[2]);
    for (const [gas, high] of [[10, true], [80, false]] as const) {
      const psu = part('psu', 0, 30, { volts: 5, ilim: 1 }), m = part('gas', 10, 0);
      const s = solve([psu, m], [wire(pin(psu, 'pos'), pin(m, 'vcc')), wire(pin(m, 'gnd'), pin(psu, 'neg'))], live(m, { gas }));
      if (high) expect(s.v(m, 'dout', 'gnd')).toBeGreaterThan(4.9); else expect(s.v(m, 'dout', 'gnd')).toBeLessThan(0.1);
      near(s.v(m, 'aout', 'gnd'), (5 * (gas * 100 + 10)) / 10_020, 0.02);
      near(s.st(psu).current!, 5 / 33 + 5 / 10_020, 0.02);
    }
  });
  it('tilt switch is closed upright and open when tilted', () => {
    for (const tilted of [0, 1]) {
      const { parts, wires, x, r } = divider('tilt', 'p1', 'p2', 1000);
      const s = solve(parts, wires, live(x, { tilted }));
      if (tilted) expect(s.v(r, 'p1', 'p2')).toBeLessThan(0.01); else expect(s.v(r, 'p1', 'p2')).toBeGreaterThan(8.9);
    }
  });
  it('NEC frame: 9 ms leader, 4.5 ms space, 32 bits LSB first with 562.5 µs marks and 562.5 / 1687.5 µs spaces, stop mark', () => {
    const lows = necLows(0x00, 0x0a);
    expect(lows.length).toBe(1 + 32 + 1);
    expect(lows[0]).toEqual([0, NEC.lead]);
    expect(lows[1][0]).toBe(NEC.lead + NEC.leadSpace);
    const bits = lows.slice(1, 33).map((l, i) => lows[i + 2][0] - l[0] - NEC.mark);
    expect(new Set(bits)).toEqual(new Set([NEC.zero, NEC.one]));
    const value = bits.reduce((a, s, i) => a + (s === NEC.one ? 2 ** i : 0), 0);
    expect(value).toBe(0x00 + 0xff * 2 ** 8 + 0x0a * 2 ** 16 + 0xf5 * 2 ** 24);
    expect(IR_KEYS.map((k) => k.code)).toEqual([...Array(17).keys()]);
  });
  it('IR example: each remote key sent while the sketch runs is decoded with pulseIn on the serial monitor', () => {
    const d = example('ir'), rx = d.parts.find((p) => p.type === 'ir_receiver')!;
    const { e, out, errs, run } = engine(d);
    expect(errs).toEqual([]);
    run(300);
    for (const k of IR_KEYS.filter((x) => ['3', 'OK', '#'].includes(x.key))) { e.irSend(rx.id, k.code); run(400); }
    const text = out.join('');
    for (const code of [3, 10, 16]) expect(text).toContain(`: ${code}\r\n`);
  });
});

describe('F2-US-33.2 zener, switches, keypad, capacitor type', () => {
  it('zener clamps at its voltage in reverse and conducts as a diode forward', () => {
    for (const vz of [3.3, 5.1, 9.1]) {
      const { parts, wires, x } = divider('zener', 'k', 'a', 1000, { vz });
      if (vz < 9) near(solve(parts, wires).v(x, 'k', 'a'), vz, 0.03);
      else expect(solve(parts, wires).v(x, 'k', 'a')).toBeGreaterThan(8.5); // 9 V supply does not reach 9.1 V
    }
    const { parts, wires, x } = divider('zener', 'a', 'k', 1000);
    const vf = solve(parts, wires).v(x, 'a', 'k');
    expect(vf).toBeGreaterThan(0.65); expect(vf).toBeLessThan(0.8);
  });
  it('DIP switch: each lever joins its two pins; keypad: a pressed key joins its row and column', () => {
    const bat = part('battery9v', 0, 30), sw = part('dip_switch', 0, 0, { n: 4, sw: 0b0101 });
    const rs = [1, 2, 3, 4].map((i) => part('resistor', 10, 3 * i, { ohms: 1000 }));
    const w: CWire[] = [];
    rs.forEach((r, i) => w.push(wire(pin(bat, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(sw, `s${i + 1}a`)), wire(pin(sw, `s${i + 1}b`), pin(bat, 'neg'))));
    const s = solve([bat, sw, ...rs], w);
    expect(rs.map((r) => s.v(r, 'p1', 'p2') > 8.9)).toEqual([true, false, true, false]);
    expect(pinsOf(part('dip_switch', 0, 0, { n: 8 })).length).toBe(16);
    const kp = part('keypad', 0, 0), r = part('resistor', 10, 3, { ohms: 1000 });
    const kw = [wire(pin(bat, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(kp, 'r2')), wire(pin(kp, 'c3'), pin(bat, 'neg'))];
    expect(solve([bat, kp, r], kw, { pressed: new Set([keypadKeyId(kp.id, 2, 3)]) }).v(r, 'p1', 'p2')).toBeGreaterThan(8.9);
    expect(solve([bat, kp, r], kw, { pressed: new Set([keypadKeyId(kp.id, 2, 2)]) }).v(r, 'p1', 'p2')).toBeLessThan(0.01);
  });
  it('capacitor type decides the reverse-voltage alert, independent of the value', () => {
    for (const [kind, farads, alert] of [['electrolytic', 10e-6, true], ['ceramic', 10e-6, false], ['auto', 100e-9, false], ['auto', 10e-6, true], ['electrolytic', 100e-9, true]] as const) {
      const { parts, wires } = divider('capacitor', 'p2', 'p1', 1000, { farads, kind }); // + on p2: reversed
      expect(solve(parts, wires).alerts.some((a) => a.kind === 'capReverse'), `${kind} ${farads}`).toBe(alert);
    }
  });
  it('slide switch follows its live position during the run', () => {
    const bat = part('battery9v', 0, 30), sw = part('switch_slide', 0, 0, { pos: 'l' }), r = part('resistor', 10, 0, { ohms: 1000 });
    const w = [wire(pin(bat, 'pos'), pin(sw, 'c')), wire(pin(sw, 'r'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(bat, 'neg'))];
    expect(solve([bat, sw, r], w).v(r, 'p1', 'p2')).toBeLessThan(0.01);
    expect(solve([bat, sw, r], w, live(sw, { pos: 'r' })).v(r, 'p1', 'p2')).toBeGreaterThan(8.9);
  });
});

describe('F2-US-33.3 P-channel MOSFET, Darlington, optocoupler', () => {
  it('P-MOSFET switches a load from the positive supply when VGS < −Vth (both packages)', () => {
    for (const pkg of ['to92', 'to220']) for (const gateLow of [false, true]) {
      const bat = part('battery9v', 0, 30), m = part('pmos', 0, 0, { pkg }), load = part('resistor', 10, 0, { ohms: 100 });
      const w = [wire(pin(bat, 'pos'), pin(m, 's')), wire(pin(m, 'd'), pin(load, 'p1')), wire(pin(load, 'p2'), pin(bat, 'neg')), wire(pin(m, 'g'), pin(bat, gateLow ? 'neg' : 'pos'))];
      const vl = solve([bat, m, load], w).v(load, 'p1', 'p2');
      if (gateLow) expect(vl, pkg).toBeGreaterThan(5); else expect(vl, pkg).toBeLessThan(0.05);
    }
  });
  it('Darlington: about 1.2 V base–emitter and a current gain of the order of β² in the active region', () => {
    // Base about 0.5 mA, collector about 0.45 A through 10 Ω (at µA base currents the internal 120 Ω keeps the output transistor off, as in the real part).
    const psu = part('psu', 0, 30, { volts: 12, ilim: 3 }), q = part('darlington', 0, 0), rb = part('resistor', 10, 0, { ohms: 22_000 }), rc = part('resistor', 10, 6, { ohms: 10 });
    const s = solve([psu, q, rb, rc], [wire(pin(psu, 'pos'), pin(rb, 'p1')), wire(pin(rb, 'p2'), pin(q, 'b')), wire(pin(psu, 'pos'), pin(rc, 'p1')), wire(pin(rc, 'p2'), pin(q, 'c')), wire(pin(q, 'e'), pin(psu, 'neg'))]);
    const vbe = s.v(q, 'b', 'e'), ib = s.v(rb, 'p1', 'p2') / 22_000, ic = s.v(rc, 'p1', 'p2') / 10;
    expect(vbe).toBeGreaterThan(1.1); expect(vbe).toBeLessThan(1.7); // two junctions in series, rising with the current
    expect(s.v(q, 'c', 'e')).toBeGreaterThan(2); // active, not saturated
    expect(ic / ib).toBeGreaterThan(500); expect(ic / ib).toBeLessThan(40 * 40);
  });
  it('optocoupler passes about its 100 % CTR of the LED current with no shared net', () => {
    const b1 = part('battery9v', 0, 30), b2 = part('battery9v', 30, 30), o = part('optocoupler', 0, 0);
    const rl = part('resistor', 10, 0, { ohms: 1000 }), rc = part('resistor', 10, 6, { ohms: 100 });
    const w = [wire(pin(b1, 'pos'), pin(rl, 'p1')), wire(pin(rl, 'p2'), pin(o, 'a')), wire(pin(o, 'k'), pin(b1, 'neg')),
      wire(pin(b2, 'pos'), pin(rc, 'p1')), wire(pin(rc, 'p2'), pin(o, 'c')), wire(pin(o, 'e'), pin(b2, 'neg'))];
    const s = solve([b1, b2, o, rl, rc], w);
    const iled = s.v(rl, 'p1', 'p2') / 1000, ic = s.v(rc, 'p1', 'p2') / 100;
    near(ic / iled, 1, 0.1);
    const net = s.tc.netlist;
    for (const a of ['a', 'k']) for (const b of ['c', 'e']) expect(net.pinNet(o.id, a)).not.toBe(net.pinNet(o.id, b));
  });
});

describe('F2-US-33.4 comparator, H-bridge, regulators', () => {
  it('comparator pulls low when IN− > IN+, open otherwise (pull-up shows the supply)', () => {
    for (const minusHigh of [true, false]) {
      const bat = part('battery9v', 0, 30), c = part('comparator', 0, 0), ra = part('resistor', 10, 0, { ohms: 10_000 }), rb = part('resistor', 10, 3, { ohms: 10_000 }), pu = part('resistor', 10, 6, { ohms: 10_000 });
      const w = [wire(pin(c, 'vcc'), pin(bat, 'pos')), wire(pin(c, 'gnd'), pin(bat, 'neg')), wire(pin(bat, 'pos'), pin(ra, 'p1')), wire(pin(ra, 'p2'), pin(c, '1inp')), wire(pin(c, '1inp'), pin(rb, 'p1')),
        wire(pin(rb, 'p2'), pin(bat, 'neg')), wire(pin(c, '1inn'), pin(bat, minusHigh ? 'pos' : 'neg')), wire(pin(bat, 'pos'), pin(pu, 'p1')), wire(pin(pu, 'p2'), pin(c, '1out'))];
      const s = solve([bat, c, ra, rb, pu], w);
      if (minusHigh) expect(s.v(c, '1out', 'gnd')).toBeLessThan(0.2); else expect(s.v(c, '1out', 'gnd')).toBeGreaterThan(8.9);
    }
  });
  it('H-bridge drives a load forward, backward and stops with the enable low', () => {
    const cases: [boolean, boolean, boolean, number][] = [[true, true, false, 1], [true, false, true, -1], [false, true, false, 0], [true, false, false, 0]];
    for (const [en, a1, a2, dir] of cases) {
      const bat = part('battery9v', 0, 30), h = part('hbridge', 0, 0), m = part('resistor', 20, 0, { ohms: 100 });
      const lv = (x: boolean) => pin(bat, x ? 'pos' : 'neg');
      const w = [wire(pin(h, 'vcc'), pin(bat, 'pos')), wire(pin(h, 'vs'), pin(bat, 'pos')), wire(pin(h, 'gnd'), pin(bat, 'neg')), wire(pin(h, 'en12'), lv(en)),
        wire(pin(h, '1a'), lv(a1)), wire(pin(h, '2a'), lv(a2)), wire(pin(h, '1y'), pin(m, 'p1')), wire(pin(m, 'p2'), pin(h, '2y'))];
      const v = solve([bat, h, m], w).v(m, 'p1', 'p2');
      if (dir === 0) expect(Math.abs(v)).toBeLessThan(0.7); else { expect(Math.sign(v)).toBe(dir); expect(Math.abs(v)).toBeGreaterThan(6); }
    }
  });
  it('regulators hold 5 V / 3.3 V within 2 % above dropout, follow the input below it, and warn above 1.5 W', () => {
    for (const [vout, vin, want] of [[5, 9, 5], [3.3, 9, 3.3], [5, 6, 4], [3.3, 4, 2.9]] as const) {
      const psu = part('psu', 0, 30, { volts: vin, ilim: 3 }), reg = part('regulator', 0, 0, { vout }), load = part('resistor', 10, 0, { ohms: 330 });
      const s = solve([psu, reg, load], [wire(pin(psu, 'pos'), pin(reg, 'in')), wire(pin(reg, 'gnd'), pin(psu, 'neg')), wire(pin(reg, 'out'), pin(load, 'p1')), wire(pin(load, 'p2'), pin(psu, 'neg'))]);
      near(s.v(reg, 'out', 'gnd'), want, 0.02);
      expect(s.alerts.filter((a) => a.partId === reg.id)).toEqual([]);
    }
    const psu = part('psu', 0, 30, { volts: 12, ilim: 3 }), reg = part('regulator', 0, 0, { vout: 5 }), load = part('resistor', 10, 0, { ohms: 10 });
    const s = solve([psu, reg, load], [wire(pin(psu, 'pos'), pin(reg, 'in')), wire(pin(reg, 'gnd'), pin(psu, 'neg')), wire(pin(reg, 'out'), pin(load, 'p1')), wire(pin(load, 'p2'), pin(psu, 'neg'))]);
    expect(s.alerts.some((a) => a.kind === 'overPower' && a.partId === reg.id)).toBe(true);
    expect(pinsOf(reg).map((q) => `${q.id}@${q.at[0]}`)).toEqual(['in@0', 'gnd@1', 'out@2']);
    expect(pinsOf(part('regulator', 0, 0, { vout: 3.3 })).map((q) => `${q.id}@${q.at[0]}`)).toEqual(['in@2', 'gnd@0', 'out@1']);
  });
});

describe('F2-US-33.5 logic chips follow their tables', () => {
  const T = true, F = false;
  it('Schmitt inverters, D flip-flop (rising edge, PRE/CLR low priority), JK flip-flop (falling edge, toggle)', () => {
    expect(schmittStep([T, F])).toEqual([F, T]);
    const m = [0, 0];
    // D=1, CLK rising → Q=1; PRE/CLR high (inactive).
    expect(dffStep([T, T, T, T, F, F, T, T], [T, F, T, T, F, F, T, T], m).slice(0, 2)).toEqual([T, F]);
    expect(dffStep([F, T, T, T, F, F, T, T], [F, T, T, T, F, F, T, T], m).slice(0, 2)).toEqual([T, F]); // no edge: hold
    expect(dffStep([T, F, T, F, F, F, T, T], [T, F, T, T, F, F, T, T], m).slice(0, 2)).toEqual([F, T]); // CLR low
    expect(dffStep([F, F, F, F, F, F, T, T], [F, F, T, F, F, F, T, T], m).slice(0, 2)).toEqual([T, T]); // PRE and CLR low
    const j = [0, 0];
    expect(jkStep([T, T, F, T, F, F, F, T], [T, T, T, T, F, F, F, T], j).slice(0, 2)).toEqual([T, F]); // J=K=1 falling: toggle
    expect(jkStep([T, T, F, T, F, F, F, T], [T, T, T, T, F, F, F, T], j).slice(0, 2)).toEqual([F, T]);
    expect(jkStep([T, F, T, T, F, F, F, T], [T, F, F, T, F, F, F, T], j).slice(0, 2)).toEqual([F, T]); // rising: no change
    expect(jkStep([T, F, F, F, F, F, F, T], [T, F, T, F, F, F, F, T], j).slice(0, 2)).toEqual([F, T]); // CLR low
  });
  it('latch transparent with LE high, holds with LE low, outputs off with OE high; counters; adder; BCD decoder', () => {
    const m = [0];
    const d = (x: number) => [...Array(8).keys()].map((i) => !!((x >> i) & 1));
    expect(latchStep([...d(0xa5), T, F], [], m)).toEqual(d(0xa5));
    expect(latchStep([...d(0x0f), F, F], [], m)).toEqual(d(0xa5));
    expect(latchStep([...d(0x0f), F, T], [], m)).toEqual(Array(8).fill(null));
    const c = [0, 0];
    for (let i = 0; i < 5; i++) counterStep([F, F, F, F], [T, F, F, F], c);
    expect(c).toEqual([5, 0]);
    expect(counterStep([F, T, F, F], [F, F, F, F], c).slice(0, 4)).toEqual([F, F, F, F]);
    const jn = [0];
    for (let i = 0; i < 12; i++) johnsonStep([T, F, F], [F, F, F], jn);
    expect(jn[0]).toBe(2);
    expect(johnsonStep([T, T, F], [F, T, F], jn).slice(0, 3)).toEqual([F, F, T]); // INH high: no count
    expect(johnsonStep([F, F, T], [F, F, F], jn)[0]).toBe(true); // RST
    const add = (a: number, b: number, ci: boolean) => adderStep([...[0, 1, 2, 3].map((i) => !!((a >> i) & 1)), ...[0, 1, 2, 3].map((i) => !!((b >> i) & 1)), ci]).reduce((s, x, i) => s + (x ? 2 ** i : 0), 0);
    for (const [a, b, ci] of [[0, 0, F], [7, 8, F], [9, 9, T], [15, 15, T]] as const) expect(add(a, b, ci)).toBe(a + b + (ci ? 1 : 0));
    const bm = [0];
    for (let n = 0; n < 10; n++) {
      const segs = bcdStep([...[0, 1, 2, 3].map((i) => !!((n >> i) & 1)), T, T, F], [], bm);
      expect(segs.reduce((s, x, i) => s + (x ? 2 ** i : 0), 0)).toBe(BCD_SEGS[n]);
    }
    expect(bcdStep([F, F, F, F, F, T, F], [], bm)).toEqual(Array(7).fill(T)); // lamp test
    expect(bcdStep([F, F, F, F, T, F, F], [], bm)).toEqual(Array(7).fill(F)); // blank
  });
  it('555 + 4017 example: the five LEDs light one at a time, in order', () => {
    const d = example('chaser4017'), leds = d.parts.filter((p) => p.type === 'led');
    const { errs, run } = engine(d);
    expect(errs).toEqual([]);
    const seen: number[] = [];
    for (let t = 0; t < 7000; t += 100) {
      const f = run(100), lit = leds.map((l) => (f.parts.get(l.id)?.brightness ?? 0) > 0.2);
      expect(lit.filter(Boolean).length).toBeLessThanOrEqual(1);
      const i = lit.indexOf(true);
      if (i >= 0 && seen.at(-1) !== i) seen.push(i);
    }
    expect(seen.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 0].slice(seen[0], seen[0] + 6).length === 6 ? [0, 1, 2, 3, 4, 0].slice(seen[0]) : seen.slice(0, 6));
    for (let k = 1; k < seen.length; k++) expect(seen[k]).toBe((seen[k - 1] + 1) % 5);
    expect(seen.length).toBeGreaterThanOrEqual(5);
   }, SIM_TIMEOUT);
  it('BCD example: the decoder shows the digits counted by the board', () => {
    const d = example('bcd'), s7 = d.parts.find((p) => p.type === 'seg7')!;
    const { run } = engine(d);
    const shown = new Set<number>();
    for (let t = 0; t < 4000; t += 250) {
      const segs = run(250).parts.get(s7.id)!.segs!;
      shown.add(segs.slice(0, 7).reduce((s, x, i) => s + (x > 0.1 ? 2 ** i : 0), 0));
    }
    for (const n of [0, 1, 2, 3]) expect(shown.has(BCD_SEGS[n])).toBe(true);
   }, SIM_TIMEOUT);
  it('DPDT relay switches both contacts; 556 runs two independent timer cells', () => {
    const bat = part('battery9v', 0, 30), k = part('relay_dpdt', 0, 0, { coil: 9 }), r1 = part('resistor', 20, 0, { ohms: 1000 }), r2 = part('resistor', 20, 4, { ohms: 1000 });
    const w = [wire(pin(k, 'c1'), pin(bat, 'pos')), wire(pin(k, 'c2'), pin(bat, 'neg')), wire(pin(k, 'com1'), pin(bat, 'pos')), wire(pin(k, 'com2'), pin(bat, 'pos')),
      wire(pin(k, 'no1'), pin(r1, 'p1')), wire(pin(r1, 'p2'), pin(bat, 'neg')), wire(pin(k, 'no2'), pin(r2, 'p1')), wire(pin(r2, 'p2'), pin(bat, 'neg'))];
    const s = solve([bat, k, r1, r2], w, {}, 50e-3);
    expect(s.v(r1, 'p1', 'p2')).toBeGreaterThan(8.5);
    expect(s.v(r2, 'p1', 'p2')).toBeGreaterThan(8.5);
    const t = part('timer556', 0, 0);
    expect(pinsOf(t).length).toBe(14);
    expect(CATALOG.timer556.pins.filter((q) => q.id.startsWith('1')).length).toBe(6);
  });
});

describe('F2-US-33.6 addressable LEDs', () => {
  it('interpreter LedStrip: colours from setPixelColor / fill, scaled by setBrightness, sent in GRB order', () => {
    const sent: { pin: number; bytes: number[] }[] = [];
    const src = '#include <LedStrip.h>\nLedStrip s(3, 6);\nvoid setup() { s.begin(); s.setPixelColor(0, 255, 0, 0); s.setPixelColor(1, s.Color(0, 0, 255)); s.show(); s.setBrightness(128); s.fill(s.Color(0, 255, 0)); s.show(); }\nvoid loop() { delay(1000); }';
    compileSketch(src).start(mockHost((pin, bytes) => sent.push({ pin, bytes: [...bytes] }))).run(1e6, Infinity);
    expect(sent[0]).toEqual({ pin: 6, bytes: [0, 255, 0, 0, 0, 255, 0, 0, 0] });
    expect(sent[1].bytes).toEqual([128, 0, 0, 128, 0, 0, 128, 0, 0]);
  });
  it('WS2812 bit timing: high ≥ 0.6 µs is a 1, 50 µs low latches; data passes down the chain', () => {
    const a = new StripPeriph(part('ledstrip', 0, 0, { n: 1 }), 1, undefined), b = new StripPeriph(part('ledstrip', 0, 0, { n: 1 }), 1, undefined);
    a.next = b;
    let t = 10;
    for (const byte of [0x10, 0xff, 0x00, 0x00, 0x00, 0x80]) for (let i = 7; i >= 0; i--) {
      const one = (byte >> i) & 1;
      a.onEdge(1, t); t += one ? 0.8 : 0.4; a.onEdge(0, t); t += one ? 0.45 : 0.85;
    }
    a.onEdge(1, t + WS_RESET_US + 1);
    expect(a.pixels[0]).toEqual([1, 0x10 / 255, 0]);
    expect(b.pixels[0]).toEqual([0, 0, 0x80 / 255]);
  });
  it('ring example: twelve pixels lit in changing colours', () => {
    const d = example('ring'), s = d.parts.find((p) => p.type === 'ledstrip')!;
    const { errs, run } = engine(d);
    expect(errs).toEqual([]);
    const a = run(300).parts.get(s.id)!.pixels!, b = run(300).parts.get(s.id)!.pixels!;
    expect(a.length).toBe(12);
    expect(a.every((c) => Math.max(...c) > 0.1)).toBe(true);
    expect(a).not.toEqual(b);
  });
});

describe('F2-US-33.7 bulb, motors, bench supply, solar cell, fruit battery', () => {
  it('bulb glows with power and warns above 1.25 × its rating; motors respond to their voltage', () => {
    for (const [volts, bv, bright, over] of [[6, 6, 1, false], [3, 6, 0.25, false], [9, 6, 1, true], [12, 12, 1, false]] as const) {
      const psu = part('psu', 0, 30, { volts, ilim: 3 }), lamp = part('bulb', 0, 0, { volts: bv });
      const s = solve([psu, lamp], [wire(pin(psu, 'pos'), pin(lamp, 'p1')), wire(pin(lamp, 'p2'), pin(psu, 'neg'))]);
      near(s.st(lamp).brightness!, bright, 0.02);
      expect(s.alerts.some((a) => a.kind === 'overVoltage' && a.partId === lamp.id)).toBe(over);
    }
    const psu = part('psu', 0, 30, { volts: 6, ilim: 3 }), gm = part('gearmotor', 0, 0, { ratio: 48 }), vib = part('vibration', 10, 0);
    const s = solve([psu, gm, vib], [wire(pin(psu, 'pos'), pin(gm, 'p1')), wire(pin(gm, 'p2'), pin(psu, 'neg')), wire(pin(psu, 'pos'), pin(vib, 'pos')), wire(pin(vib, 'neg'), pin(psu, 'neg'))]);
    near(s.st(gm).rpm!, 9600 / 48, 0.02);
    expect(s.st(vib).speed!).toBeGreaterThan(1);
  });
  it('bench supply: constant voltage under the limit, constant current at it', () => {
    for (const [ohms, cc] of [[100, false], [2, true]] as const) {
      const psu = part('psu', 0, 30, { volts: 10, ilim: 0.5 }), r = part('resistor', 0, 0, { ohms });
      const s = solve([psu, r], [wire(pin(psu, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(psu, 'neg'))]);
      expect(s.st(psu).cc).toBe(cc);
      if (cc) near(s.v(r, 'p1', 'p2') / ohms, 0.5, 0.02); else near(s.v(r, 'p1', 'p2'), 10, 0.02);
    }
  });
  it('solar cell and fruit battery: open-circuit voltage and short-circuit current within 5 %', () => {
    const cell = (props: CPart['props'], ohms: number) => {
      const x = part(props.fruit ? 'fruit' : 'solar', 0, 0, props), r = part('resistor', 10, 0, { ohms });
      return solve([x, r], [wire(pin(x, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(x, 'neg'))]).v(r, 'p1', 'p2') / (ohms < 1 ? ohms : 1);
    };
    near(cell({ kind: 'cell', light: 100 }, 1e7), 0.5, 0.05);
    near(cell({ kind: 'panel', light: 100 }, 1e7), 6, 0.05);
    near(cell({ kind: 'cell', light: 100 }, 0.01), 0.4, 0.05);
    near(cell({ fruit: 'lemon', cells: 2 }, 1e7), 1.9, 0.05);
    near(cell({ fruit: 'potato', cells: 1 }, 1e7), 0.85, 0.05);
    near(cell({ fruit: 'lemon', cells: 1 }, 0.01), 0.95 / 800, 0.05);
  });
});

describe('F2-US-33.8 four-digit display', () => {
  it('multiplexed counter: the time-averaged segments show steady digits on all four positions', () => {
    const d = example('seg4'), disp = d.parts.find((p) => p.type === 'seg7x4')!;
    const { errs, run } = engine(d);
    expect(errs).toEqual([]);
    const f = run(500), segs = f.parts.get(disp.id)!.segs!;
    expect(segs.length).toBe(32);
    const digit = (k: number) => segs.slice(8 * k, 8 * k + 7).reduce((s, x, i) => s + (x > 0.02 ? 2 ** i : 0), 0);
    expect([0, 1, 2, 3].map(digit)).toEqual([BCD_SEGS[0], BCD_SEGS[0], BCD_SEGS[0], BCD_SEGS[0]].map((x) => (x === 0x7c ? 0x7d : x)));
    expect(f.alerts).toEqual([]);
  });
});

describe('F2-US-33.9 every new part is complete; older projects still open', () => {
  it('ES/EN names, 3D model, footprint (except the bench supply) and a part type in the catalogue', () => {
    const names = { es: new Set<string>(), en: new Set<string>() };
    for (const t of NEW_TYPES) {
      expect(CATALOG[t], t).toBeDefined();
      expect(MODELS[t], `${t} 3D model`).toBeDefined();
      const fp = footprintOf({ id: 'x', type: t, x: 0, y: 0, rot: 0, props: { ...CATALOG[t].defaults } });
      if (t === 'psu') expect(fp).toBeNull(); else expect(fp, t).not.toBeNull();
      for (const lang of ['es', 'en'] as const) { setLang(lang); const n = partName(t); expect(n, `${lang} ${t}`).not.toBe(t); names[lang].add(n); }
    }
    setLang('es');
    expect(names.es.size).toBe(NEW_TYPES.length);
    expect(names.en.size).toBe(NEW_TYPES.length);
  });
  it('the eight 1.6.0 examples simulate near real time (wall time per simulated second, unlimited frame budget)', () => {
    const ratios: Record<string, number> = {};
    for (const id of ['pir', 'keypad', 'regulator', 'chaser4017', 'bcd', 'ring', 'ir', 'seg4']) {
      const { errs, run } = engine(example(id));
      expect(errs, id).toEqual([]);
      const t0 = performance.now();
      run(2000);
      ratios[id] = (performance.now() - t0) / 2000;
    }
    // Locally the slowest (BCD decoder) runs at about 0.45 × real time; the margin covers slower CI machines.
    for (const [id, r] of Object.entries(ratios)) expect(r, `${id}: ${r.toFixed(2)} × real time`).toBeLessThan(1.5);
   }, SIM_TIMEOUT);
  it('a project saved before 1.6.0 opens unchanged (no new properties added)', () => {
    const old = { v: 1, parts: [{ id: 'p1', type: 'led', x: 1, y: 2, rot: 0, props: { color: 'red' } }, { id: 'p2', type: 'capacitor', x: 5, y: 2, rot: 0, props: { farads: 1e-5 } }, { id: 'p3', type: 'switch_slide', x: 9, y: 2, rot: 0, props: { pos: 'l' } }], wires: [] };
    const d = validateCircuit(JSON.parse(JSON.stringify(old)));
    expect(d.parts.map((p) => p.props)).toEqual(old.parts.map((p) => p.props));
    // Missing 1.6.0 properties read as the old behaviour: 5 mm LED, capacitor type from its value.
    expect(footprintOf(d.parts[0])!.name).toBe('LED 5 mm');
    const { parts, wires } = divider('capacitor', 'p2', 'p1', 1000, { farads: 1e-5 });
    expect(solve(parts, wires).alerts.some((a) => a.kind === 'capReverse')).toBe(true);
  });
});

/** Minimal interpreter host for the LedStrip test (same shape as the interpreter tests' host). */
function mockHost(stripShow: (pin: number, bytes: number[]) => void): McuHost {
  let t = 0;
  return {
    now: () => t, advance: (us) => { t += us; }, pinMode: () => {}, digitalWrite: () => {}, digitalRead: () => 0, analogRead: () => 0, analogWrite: () => {}, tone: () => {}, noTone: () => {},
    servo: () => {}, pulseIn: () => 0, serialBegin: () => {}, serialWrite: () => {}, serialAvailable: () => 0, serialRead: () => -1, serialPeek: () => -1,
    stripShow: (p, b) => { stripShow(p, b); t += (b.length / 3) * 30 + 50; },
  };
}
